import express from 'express';
import bodyParser from 'body-parser';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';
import tmp from 'tmp';
import multer from 'multer';
import AdmZip from 'adm-zip';
import cors from 'cors';

const app = express();
app.use(bodyParser.json());
app.use(cors({ origin: 'http://localhost:5173' }));
app.options('*', cors());

const PORT = 3210;
const WORKSPACE_ROOT = process.env.WORKSPACE_ROOT || '/workspace';
const OUTPUT_DIR = process.env.OUTPUT_DIR || '/app/data';
await fs.ensureDir(OUTPUT_DIR);

const upload = multer({ dest: os.tmpdir() });

function withinWorkspace(target) {
  const resolved = path.resolve(target);
  const root = path.resolve(WORKSPACE_ROOT);
  return resolved.startsWith(root + path.sep) || resolved === root;
}

function styleToExt(style) {
  return style === 'markdown' ? 'md' : style === 'json' ? 'json' : style === 'plain' ? 'txt' : 'xml';
}

app.get('/healthz', (_req, res) => res.json({ ok: true }));

// Mode 1: Mounted Path
app.post('/pack', async (req, res) => {
  try {
    const { subpath='.', style='markdown', compress=false, maxFileSizeMB=50, include=[], ignore=[], saveTo='app' } = req.body || {};
    const targetDir = path.resolve(WORKSPACE_ROOT, subpath);
    if (!withinWorkspace(targetDir)) return res.status(400).json({ error: 'Path must be inside WORKSPACE_ROOT' });
    const stat = await fs.stat(targetDir).catch(() => null);
    if (!stat || !stat.isDirectory()) return res.status(404).json({ error: 'Target directory not found' });

    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const folderName = path.basename(targetDir);
    const outName = `${folderName}-packed-${ts}.${styleToExt(style)}`;
    const appOutDir = OUTPUT_DIR;
    const projectOutDir = path.join(WORKSPACE_ROOT, 'data');
    const outDir = saveTo === 'project' ? projectOutDir : appOutDir;
    await fs.ensureDir(outDir);
    const outPath = path.join(outDir, outName);

    const config = {
      input: { maxFileSize: Math.round(Number(maxFileSizeMB) * 1024 * 1024) },
      output: { filePath: outPath, style, parsableStyle: false },
      ignore: { useGitignore: true, useDefaultPatterns: true, customPatterns: ignore },
      include
    };

    const cfgFile = tmp.fileSync({ postfix: '.json' });
    await fs.writeJson(cfgFile.name, config, { spaces: 2 });

    const repomixBin = path.resolve('node_modules/.bin/repomix');
    const args = [targetDir, '-c', cfgFile.name, '--style', style];
    if (compress) args.push('--compress');

    const child = spawn(repomixBin, args, { stdio: 'pipe' });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('close', async (code) => {
      if (code !== 0) return res.status(500).json({ error: 'Repomix failed', details: stderr });
      if (!(await fs.pathExists(outPath))) return res.status(500).json({ error: 'Output not found' });
      const stats = await fs.stat(outPath);
      res.json({ ok: true, file: path.basename(outPath), bytes: stats.size, savedTo: outDir, downloadUrl: `/download/${encodeURIComponent(path.basename(outPath))}` });
    });
  } catch (e) {
    console.error(e); res.status(500).json({ error: 'Unexpected error', details: String(e) });
  }
});

// Mode 2: Local Picker (zip upload)
app.post('/pack-upload', upload.single('zip'), async (req, res) => {
  try {
    const style = String(req.query.style || 'markdown');
    const compress = String(req.query.compress || 'false') === 'true';
    const maxFileSizeMB = Number(req.query.maxFileSizeMB || 50);
    const saveTo = String(req.query.saveTo || 'app'); // 'app' | 'project'
    const folderName = String(req.query.folderName || 'folder');

    if (!req.file) return res.status(400).json({ error: 'No zip uploaded' });

    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codepack-'));
    const zip = new AdmZip(req.file.path);
    zip.extractAllTo(workDir, true);

    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const outName = `${folderName}-packed-${ts}.${styleToExt(style)}`;
    const appOutDir = OUTPUT_DIR; await fs.ensureDir(appOutDir);
    const outPathApp = path.join(appOutDir, outName);
    const outPathTmp = path.join(os.tmpdir(), outName);
    const outPath = saveTo === 'app' ? outPathApp : outPathTmp;

    const config = {
      input: { maxFileSize: Math.round(maxFileSizeMB * 1024 * 1024) },
      output: { filePath: outPath, style, parsableStyle: false },
      ignore: { useGitignore: true, useDefaultPatterns: true, customPatterns: [] },
      include: []
    };

    const cfgFile = tmp.fileSync({ postfix: '.json' });
    await fs.writeJson(cfgFile.name, config, { spaces: 2 });

    const repomixBin = path.resolve('node_modules/.bin/repomix');
    const args = [workDir, '-c', cfgFile.name, '--style', style];
    if (compress) args.push('--compress');

    const child = spawn(repomixBin, args, { stdio: 'pipe' });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('close', async (code) => {
      try {
        if (code !== 0) return res.status(500).json({ error: 'Repomix failed', details: stderr });
        if (!(await fs.pathExists(outPath))) return res.status(500).json({ error: 'Output not found' });

        if (saveTo === 'app') {
          const stats = await fs.stat(outPath);
          res.json({ ok: true, file: path.basename(outPath), bytes: stats.size, savedTo: appOutDir, downloadUrl: `/download/${encodeURIComponent(path.basename(outPath))}` });
        } else {
          // stream to browser (user writes to <selected>/data/)
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Content-Disposition', `attachment; filename="${path.basename(outPath)}"`);
          res.sendFile(outPath, async () => { await fs.remove(outPath).catch(()=>{}); });
        }
      } finally {
        await fs.remove(workDir).catch(()=>{});
        await fs.remove(req.file.path).catch(()=>{});
      }
    });
  } catch (e) {
    console.error(e); res.status(500).json({ error: 'Unexpected error', details: String(e) });
  }
});

app.get('/download/:name', async (req, res) => {
  const file = req.params.name;
  const full = path.join(OUTPUT_DIR, file);
  if (!(await fs.pathExists(full))) return res.status(404).end();
  res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
  res.sendFile(full);
});

app.listen(PORT, () => console.log(`API listening on :${PORT}`));