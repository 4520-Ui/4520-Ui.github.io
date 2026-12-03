import { parse as parseYaml } from 'yaml';
import { draftRow, publication } from './drafts.js';
import { prepareArticle } from './article.js';
import { json, one, readJson, RequestError, requireThat, run } from './http.js';

function githubClient(env, remote) {
  requireThat(
    env.PUBLISH_TOKEN && /^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPOSITORY || ''),
    503,
    '发布凭据尚未配置。',
  );
  return async (path, method = 'GET', body) => {
    const response = await remote('https://api.github.com/repos/' + env.GITHUB_REPOSITORY + path, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
      headers: {
        Authorization: 'Bearer ' + env.PUBLISH_TOKEN,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'Evan-Wu-Author',
      },
      body: body && JSON.stringify(body),
    });
    requireThat(
      response.ok,
      response.status === 422 || response.status === 409 ? 409 : 502,
      'GitHub 返回 ' + response.status + '，请核对凭据、分支状态后重试。',
    );
    return response.json();
  };
}
function base64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

async function checkPublicLinks(links, origin, remote) {
  for (const link of links) {
    const url = new URL(link, origin);
    const response = await remote(url.origin + url.pathname + url.search, {
      method: url.hash ? 'GET' : 'HEAD',
      redirect: 'manual',
    });
    requireThat(response.ok, 422, '找不到站内地址 ' + link + '。');
    if (url.hash) {
      let target;
      try {
        target = decodeURIComponent(url.hash.slice(1));
      } catch {
        throw new RequestError(422, '标题链接编码无效。');
      }
      const html = await response.text();
      requireThat(
        Array.from(html.matchAll(/\bid\s*=\s*["']([^"']+)["']/gi), (match) => match[1]).includes(target),
        422,
        '找不到标题 ' + link + '。',
      );
    }
  }
}

async function prepareCommit(env, row, article, gh) {
  const branch = encodeURIComponent(env.PUBLISH_BRANCH || 'main');
  const head = (await gh('/git/ref/heads/' + branch)).object.sha;
  const baseTree = (await gh('/git/commits/' + head)).tree.sha;
  const tree = await gh('/git/trees/' + baseTree + '?recursive=1');
  requireThat(!tree.truncated, 503, '仓库文件列表不完整，本次发布已暂停。');
  const entries = new Map(tree.tree.map((item) => [item.path, item]));
  const existing = entries.get(article.path);
  requireThat(
    (existing?.sha || null) === row.applied_blob,
    409,
    '这个网址已被占用，或已上线的文章在别处被修改。请核对后再发布。',
  );
  // Filenames need not match slugs in Astro. Respect existing manually authored frontmatter.
  if (!row.applied_blob) {
    for (const file of tree.tree) {
      if (file.type !== 'blob' || !/^src\/content\/(manual-notes|notes)\/.+\.md$/.test(file.path)) continue;
      const blob = await gh('/git/blobs/' + file.sha);
      const bytes = Uint8Array.from(atob(blob.content.replace(/\s/g, '')), (c) => c.charCodeAt(0));
      const header = new TextDecoder().decode(bytes).match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
      requireThat(
        header && parseYaml(header[1])?.slug !== article.slug,
        409,
        '请检查既有笔记的网址或文章属性。',
      );
    }
  }
  const updates = [];
  for (const file of article.files) {
    const image = await one(env.DB, 'SELECT bytes FROM media WHERE draft_id=? AND id=?', row.id, file.id);
    requireThat(image, 422, '找不到已确认的图片。');
    const blob = await gh('/git/blobs', 'POST', {
      content: base64(new Uint8Array(image.bytes)),
      encoding: 'base64',
    });
    updates.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const published = await gh('/git/blobs', 'POST', { content: article.article, encoding: 'utf-8' });
  updates.push({ path: article.path, mode: '100644', type: 'blob', sha: published.sha });
  updates.push({
    path: 'public/author-release/' + article.slug + '.json',
    mode: '100644',
    type: 'blob',
    content: JSON.stringify({ article: published.sha }),
  });
  const next = await gh('/git/trees', 'POST', { base_tree: baseTree, tree: updates });
  const commit = await gh('/git/commits', 'POST', {
    message: 'Publish article ' + article.slug,
    tree: next.sha,
    parents: [head],
  });
  return { sha: commit.sha, blob: published.sha };
}

async function mark(env, row, values, state) {
  const entries = Object.entries(values);
  const result = await run(
    env.DB,
    'UPDATE drafts SET ' +
      entries.map(([key]) => key + '=?').join(',') +
      ' WHERE id=? AND pub_nonce=? AND pub_status=?',
    ...entries.map(([, value]) => value),
    row.id,
    row.pub_nonce,
    state,
  );
  return result.meta.changes === 1;
}
async function markApplied(env, row) {
  return mark(
    env,
    row,
    {
      pub_status: 'pending',
      pub_error: null,
      applied_blob: row.pub_candidate_blob,
      applied_slug: row.pub_slug,
    },
    'submitting',
  );
}

async function refresh(env, id, remote) {
  let row = await draftRow(env.DB, id);
  const age = Date.now() - row.pub_started;
  if (row.pub_status === 'submitting' && age > 120_000) {
    if (!row.pub_sha) {
      await mark(env, row, { pub_status: 'failed', pub_error: '上次提交未完成，请重新发布。' }, 'submitting');
    } else {
      // A lost HTTP response may follow a successful ref write. Check ancestry before retrying.
      const gh = githubClient(env, remote);
      const branch = encodeURIComponent(env.PUBLISH_BRANCH || 'main');
      const comparison = await gh('/compare/' + row.pub_sha + '...' + branch);
      if (['ahead', 'identical'].includes(comparison.status)) await markApplied(env, row);
      else
        await mark(
          env,
          row,
          { pub_status: 'failed', pub_error: '提交尚未进入发布分支，请重试。' },
          'submitting',
        );
    }
    row = await draftRow(env.DB, id);
  }
  if (row.pub_status === 'pending') {
    const url =
      env.SITE_ORIGIN + '/author-release/' + row.pub_slug + '.json?version=' + row.pub_candidate_blob;
    const live = await remote(url, { redirect: 'manual', headers: { 'Cache-Control': 'no-cache' } });
    if (live.ok && (await live.json().catch(() => null))?.article === row.pub_candidate_blob) {
      await mark(env, row, { pub_status: 'live', pub_error: null }, 'pending');
    } else if (age > 15_000) {
      const gh = githubClient(env, remote);
      const runs = await gh(
        '/actions/workflows/deploy.yml/runs?head_sha=' + row.pub_sha + '&event=push&per_page=10',
      );
      const latest = runs.workflow_runs[0];
      if (latest?.status === 'completed' && !['success', 'cancelled'].includes(latest.conclusion)) {
        await mark(
          env,
          row,
          { pub_status: 'failed', pub_error: '站点检查或部署失败。旧版仍在线，请查看该提交的发布记录。' },
          'pending',
        );
      } else if (age > 30 * 60_000) {
        await mark(
          env,
          row,
          { pub_status: 'failed', pub_error: '尚未确认上线。请检查工作流是否运行，再重试发布。' },
          'pending',
        );
      }
    }
    row = await draftRow(env.DB, id);
  }
  return row;
}

export async function publish(request, env, id, remote) {
  const row = await refresh(env, id, remote);
  if (request.method === 'GET') return json({ publication: publication(row, env) });
  const input = await readJson(request);
  requireThat(input.revision === row.revision, 409, '请先重新载入最新草稿再发布。');
  if (['submitting', 'pending', 'live'].includes(row.pub_status) && row.pub_revision === row.revision)
    return json({ publication: publication(row, env) });
  requireThat(!['pending', 'submitting'].includes(row.pub_status), 409, '前一个版本正在发布，请稍后再试。');
  const gh = githubClient(env, remote);
  const article = await prepareArticle(env.DB, row, input.mediaIds, env.SITE_ORIGIN);
  await checkPublicLinks(article.publicLinks, env.SITE_ORIGIN, remote);
  const nonce = crypto.randomUUID();
  const claim = await run(
    env.DB,
    `UPDATE drafts SET pub_nonce=?,pub_status='submitting',pub_started=?,pub_revision=?,pub_slug=?,pub_error=NULL,pub_sha=NULL,pub_candidate_blob=NULL
    WHERE id=? AND revision=? AND pub_status NOT IN ('submitting','pending')
    AND NOT EXISTS (SELECT 1 FROM drafts WHERE id!=? AND (applied_slug=? OR (pub_slug=? AND pub_status IN ('submitting','pending'))))`,
    nonce,
    Date.now(),
    row.revision,
    article.slug,
    id,
    row.revision,
    id,
    article.slug,
    article.slug,
  );
  requireThat(claim.meta.changes === 1, 409, '稿件版本已变更或网址已被占用，请重新核对。');
  const active = { ...row, pub_nonce: nonce, pub_slug: article.slug };
  let refAttempted = false;
  try {
    const candidate = await prepareCommit(env, row, article, gh);
    Object.assign(active, { pub_sha: candidate.sha, pub_candidate_blob: candidate.blob });
    requireThat(
      await mark(
        env,
        active,
        { pub_sha: candidate.sha, pub_candidate_blob: candidate.blob, pub_started: Date.now() },
        'submitting',
      ),
      409,
      '本次发布已过期，请重试。',
    );
    refAttempted = true;
    await gh('/git/refs/heads/' + encodeURIComponent(env.PUBLISH_BRANCH || 'main'), 'PATCH', {
      sha: candidate.sha,
      force: false,
    });
    await markApplied(env, active);
  } catch (error) {
    // On a network failure after updating the ref, refresh() reconciles by commit SHA.
    if (!refAttempted || (error instanceof RequestError && error.status === 409)) {
      await mark(
        env,
        active,
        {
          pub_status: 'failed',
          pub_error: error instanceof RequestError ? error.message : '未能提交文章，请重试。',
        },
        'submitting',
      );
      throw error;
    }
  }
  return json({ publication: publication(await draftRow(env.DB, id), env) }, 202);
}
