/**
 * @file Prepara y verifica el estado de GitHub Pages en CI.
 * - Si DEPLOY_TARGET=vercel o Pages no está activo (404), omite el despliegue sin fallar.
 * - Si existe PAGES_ADMIN_TOKEN, habilita Pages (workflow) y autoriza la rama `produccion`.
 */

import fs from 'node:fs';

const {
  GITHUB_TOKEN = '',
  PAGES_ADMIN_TOKEN = '',
  DEPLOY_TARGET = '',
  GITHUB_REPOSITORY = '',
  DEPLOY_BRANCH = 'produccion',
  GITHUB_OUTPUT = '',
  GITHUB_STEP_SUMMARY = ''
} = process.env;

function setOutput(key, value) {
  if (GITHUB_OUTPUT) {
    fs.appendFileSync(GITHUB_OUTPUT, `${key}=${value}\n`);
  }
}

function addSummary(lines) {
  if (GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
  }
}

async function ghApi(path, token, { method = 'GET', body } = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, ok: res.ok, data };
}

async function provisionPagesWithAdmin(repo, branch, adminToken) {
  const current = await ghApi(`/repos/${repo}/pages`, adminToken);
  if (current.status === 404) {
    const created = await ghApi(`/repos/${repo}/pages`, adminToken, {
      method: 'POST',
      body: { build_type: 'workflow' }
    });
    if (!created.ok) {
      addSummary([
        '### Validación CI completada ✅',
        `- No se pudo auto-habilitar GitHub Pages (\`HTTP ${created.status}\`).`,
        '- Verifica visibilidad pública o permisos de `GITHUB_TOKEN_OLIMPIADAS` (Pages/Administration Write); si usas **Vercel**, ignora este aviso.'
      ]);
      return false;
    }
  } else if (!current.ok) {
    addSummary([
      '### Aviso de aprovisionamiento Pages ⚠️',
      `- No se pudo leer el estado de Pages con el token admin (\`HTTP ${current.status}\`).`,
      '- Verifica que `GITHUB_TOKEN_OLIMPIADAS` esté aprobado en la organización con permisos `Pages: Read and write` y `Administration: Read and write`.'
    ]);
    return false;
  } else if (current.data?.build_type !== 'workflow') {
    const updated = await ghApi(`/repos/${repo}/pages`, adminToken, {
      method: 'PUT',
      body: { build_type: 'workflow' }
    });
    if (!updated.ok) {
      addSummary([
        '### Aviso de aprovisionamiento Pages ⚠️',
        `- Pages sigue en modo \`${current.data?.build_type}\`; no se pudo cambiar a \`workflow\` (\`HTTP ${updated.status}\`).`,
        '- Cambia manualmente **Settings → Pages → Source** a **GitHub Actions**.'
      ]);
      return false;
    }
  }

  const envRes = await ghApi(`/repos/${repo}/environments/github-pages`, adminToken, {
    method: 'PUT',
    body: {
      deployment_branch_policy: {
        custom_branch_policies: true,
        protected_branches: false
      }
    }
  });
  if (!envRes.ok) return true;

  const policies = await ghApi(
    `/repos/${repo}/environments/github-pages/deployment-branch-policies`,
    adminToken
  );
  const exists = Array.isArray(policies.data?.branch_policies)
    ? policies.data.branch_policies.some((p) => p.name === branch)
    : false;

  if (!exists) {
    await ghApi(`/repos/${repo}/environments/github-pages/deployment-branch-policies`, adminToken, {
      method: 'POST',
      body: { name: branch }
    });
  }
  return true;
}

async function main() {
  if (DEPLOY_TARGET.toLowerCase() === 'vercel') {
    setOutput('should_deploy', 'false');
    addSummary([
      '### Validación CI completada ✅',
      '- `DEPLOY_TARGET=vercel`: pruebas y compilación Vite verificadas; despliegue en GitHub Pages omitido.'
    ]);
    return;
  }

  if (!GITHUB_REPOSITORY) {
    setOutput('should_deploy', 'false');
    return;
  }

  if (PAGES_ADMIN_TOKEN) {
    const ready = await provisionPagesWithAdmin(GITHUB_REPOSITORY, DEPLOY_BRANCH, PAGES_ADMIN_TOKEN);
    if (!ready) {
      setOutput('should_deploy', 'false');
      return;
    }
  }

  const checkToken = PAGES_ADMIN_TOKEN || GITHUB_TOKEN;
  const pages = await ghApi(`/repos/${GITHUB_REPOSITORY}/pages`, checkToken);

  if (pages.ok && pages.data?.build_type === 'workflow') {
    setOutput('should_deploy', 'true');
    return;
  }

  setOutput('should_deploy', 'false');
  addSummary([
    '### Validación CI completada ✅',
    '- Pruebas unitarias y compilación Vite (`dist/`) correctas.',
    `- GitHub Pages en modo **GitHub Actions** no está activo (\`HTTP ${pages.status}\`), por lo que se omitió el despliegue en Pages.`,
    '- **Si despliegas en Vercel:** el repositorio ya incluye `vercel.json` (rama recomendada: `produccion`).',
    '- **Si despliegas en GitHub Pages:** ejecuta `./scripts/setup-pages.sh` o habilita **Settings → Pages → Source: GitHub Actions** y permite `produccion` en **Settings → Environments → github-pages**.'
  ]);
}

main().catch((err) => {
  console.error('Error verificando estado de Pages:', err);
  process.exit(1);
});
