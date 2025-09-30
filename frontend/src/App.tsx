import React, { useState } from 'react'
import JSZip from 'jszip'

const apiBase = import.meta.env.VITE_API_BASE || 'http://localhost:3210'

const DEFAULT_ALLOWLIST = [
  'ts','tsx','js','jsx','mjs','cjs','json','md','mdx','yml','yaml','toml','ini','conf','txt','css','scss','less','html','xml',
  'go','rs','py','java','kt','gradle','swift','m','mm','c','cc','cpp','h','hpp','cs','rb','php','sql','sh','bash','bat','ps1','dockerfile','make','mk'
]

const DEFAULT_SKIP_DIRS = ['node_modules','.git','build','dist','out','bin','obj','.next','.turbo','.vercel','.cache','.vscode']

export default function App() {
  const [mode, setMode] = useState<'mounted'|'picker'>('picker')
  const [dirHandle, setDirHandle] = useState<FileSystemDirectoryHandle|null>(null)
  const [folderName, setFolderName] = useState<string>('')
  const [subpath, setSubpath] = useState('.')
  const [style, setStyle] = useState<'xml'|'markdown'|'json'|'plain'>('markdown')
  const [compress, setCompress] = useState(false)
  const [maxMB, setMaxMB] = useState(1)
  const [allowlist, setAllowlist] = useState<string>(DEFAULT_ALLOWLIST.join(','))
  const [includeSecrets, setIncludeSecrets] = useState<boolean>(false)
  const [saveLocation, setSaveLocation] = useState<'app'|'project'>('app')
  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function chooseFolder() {
    try {
      // @ts-ignore
      const handle: FileSystemDirectoryHandle = await (window as any).showDirectoryPicker()
      setDirHandle(handle)
      setFolderName(handle.name)
      setError(null)
    } catch (e:any) {
      if (e?.name !== 'AbortError') setError('Folder selection was cancelled or not supported by this browser.')
    }
  }

  function releaseFolder() { setDirHandle(null); setFolderName('') }
  function extOf(name: string) { const m = name.toLowerCase().match(/\.([a-z0-9]+)$/); return m?m[1]:'' }
  function shouldSkipDir(name: string) { return DEFAULT_SKIP_DIRS.includes(name) }
  function isAllowedFile(name: string) {
    if (!includeSecrets) {
      const secretLike = /(^\.env(\..+)?$|\.pem$|\.key$|id_rsa$|id_ed25519$|\.p12$|\.keystore$|\.jks$)/i
      if (secretLike.test(name)) return false
    }
    const list = allowlist.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean)
    if (name.toLowerCase() === 'dockerfile') return list.includes('dockerfile')
    const ext = extOf(name)
    return list.includes(ext)
  }

  async function* walk(dir: FileSystemDirectoryHandle, prefix=''): AsyncGenerator<{path:string, file:File}> {
    for await (const [name, handle] of (dir as any).entries()) {
      if (handle.kind === 'directory') {
        if (shouldSkipDir(name)) continue
        yield* walk(handle as FileSystemDirectoryHandle, `${prefix}${name}/`)
      } else if (handle.kind === 'file') {
        const file = await (handle as FileSystemFileHandle).getFile()
        if (!isAllowedFile(name)) continue
        if (file.size > maxMB * 1024 * 1024) continue
        yield { path: `${prefix}${name}`, file }
      }
    }
  }

  async function runPicker() {
    if (!dirHandle) { setError('Pick a folder first.'); return }
    setLoading(true); setError(null); setResult(null)
    try {
      const zip = new JSZip()
      for await (const {path, file} of walk(dirHandle)) {
        zip.file(path, await file.arrayBuffer(), { compression: 'STORE' })
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' })
      const form = new FormData()
      form.append('zip', zipBlob, `${folderName||'folder'}.zip`)

      const saveTo = saveLocation === 'app' ? 'app' : 'project'
      const res = await fetch(`${apiBase}/pack-upload?style=${style}&compress=${compress}&maxFileSizeMB=${maxMB}&saveTo=${saveTo}&folderName=${encodeURIComponent(folderName)}`, { method: 'POST', body: form })

      const ct = res.headers.get('content-type') || ''
      if (!res.ok) throw new Error(`API error: ${res.status}`)

      if (saveTo === 'app' && ct.includes('application/json')) {
        const j = await res.json(); setResult(j)
      } else {
        const packedBlob = await res.blob()
        try {
          // @ts-ignore
          const dataDir = await (dirHandle as any).getDirectoryHandle('data', { create: true })
          const now = new Date().toISOString().replace(/[:.]/g,'-')
          const filename = `${folderName}-packed-${now}.${style === 'markdown' ? 'md' : style === 'json' ? 'json' : style === 'plain' ? 'txt' : 'xml'}`
          // @ts-ignore
          const fh = await dataDir.getFileHandle(filename, { create: true })
          // @ts-ignore
          const w = await fh.createWritable(); await w.write(packedBlob); await w.close()
          setResult({ file: filename, bytes: packedBlob.size, savedTo: `${folderName}/data/${filename}` })
        } catch {
          const url = URL.createObjectURL(packedBlob)
          const a = document.createElement('a'); a.href = url; a.download = 'packed.txt'; a.click(); URL.revokeObjectURL(url)
          setResult({ file: 'packed.txt', bytes: packedBlob.size, savedTo: 'downloaded via browser' })
        }
      }
    } catch (e:any) {
      setError(String(e.message || e))
    } finally {
      releaseFolder(); // drop handle to avoid Explorer lock
      setLoading(false)
    }
  }

  async function runMounted() {
    setLoading(true); setError(null); setResult(null)
    try {
      const r = await fetch(`${apiBase}/pack`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subpath, style, compress, maxFileSizeMB: maxMB, saveTo: saveLocation })
      })
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Failed'); setResult(j)
    } catch (e:any) { setError(String(e.message || e)) } finally { setLoading(false) }
  }

  return (
    <div style={{ fontFamily: 'ui-sans-serif, system-ui', color: '#e5e7eb', background:'#0b0f17', minHeight:'100vh', padding:'2rem' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>CodePack</h1>
      <p style={{ opacity: .8 }}>Turn a local project into a single AI‑friendly file.</p>

      <div style={{ display:'grid', gap:'12px', maxWidth: 820, marginTop: '1rem' }}>
        <label>
          <div>Mode</div>
          <select value={mode} onChange={e=>setMode(e.target.value as any)} style={{ width:'100%', padding:'8px', borderRadius:8, background:'#111827', border:'1px solid #1f2937', color:'#e5e7eb' }}>
            <option value="picker">Local Picker (no Docker mount)</option>
            <option value="mounted">Mounted Path (requires docker volume)</option>
          </select>
        </label>

        {mode==='picker' && (
          <div style={{ display:'grid', gap:12 }}>
            <div style={{ display:'flex', gap:12, alignItems:'center' }}>
              <button onClick={chooseFolder} style={{ padding:'8px 12px', borderRadius:10, background:'#1f2937', border:'1px solid #374151', color:'white', fontWeight:600, cursor:'pointer' }}>Choose Folder</button>
              <button onClick={releaseFolder} title="Release folder handle" style={{ padding:'8px 12px', borderRadius:10, background:'#0f172a', border:'1px solid #374151', color:'#cbd5e1', cursor:'pointer' }}>Eject</button>
            </div>
            <div>Selected: <b>{folderName || '—'}</b></div>
          </div>
        )}

        {mode==='mounted' && (
          <label>
            <div>Subfolder inside mounted workspace</div>
            <input value={subpath} onChange={e=>setSubpath(e.target.value)} placeholder='.' style={{ width:'100%', padding:'8px', borderRadius:8, background:'#111827', border:'1px solid #1f2937', color:'#e5e7eb' }} />
          </label>
        )}

        <fieldset style={{ border:'1px solid #1f2937', borderRadius:10, padding:12 }}>
          <legend style={{ padding:'0 6px' }}>Save location</legend>
          <label style={{ marginRight: 16 }}><input type="radio" checked={saveLocation==='app'} onChange={()=>setSaveLocation('app')} /> App data folder (recommended)</label>
          <label><input type="radio" checked={saveLocation==='project'} onChange={()=>setSaveLocation('project')} /> Selected project /data</label>
        </fieldset>

        <label>
          <div>Style</div>
          <select value={style} onChange={e=>setStyle(e.target.value as any)} style={{ width:'100%', padding:'8px', borderRadius:8, background:'#111827', border:'1px solid #1f2937', color:'#e5e7eb' }}>
            <option value="markdown">markdown (.md)</option>
            <option value="xml">xml (.xml)</option>
            <option value="json">json (.json)</option>
            <option value="plain">plain (.txt)</option>
          </select>
        </label>

        <label>
          <input type="checkbox" checked={compress} onChange={e=>setCompress(e.target.checked)} />
          <span style={{ marginLeft: 8 }}>Compress (keep key code elements)</span>
        </label>

        <label>
          <div>Per‑file max size (MB)</div>
          <input type="number" value={maxMB} min={0.1} step={0.1} onChange={e=>setMaxMB(parseFloat(e.target.value||'0.1'))} style={{ width:'100%', padding:'8px', borderRadius:8, background:'#111827', border:'1px solid #1f2937', color:'#e5e7eb' }} />
        </label>

        <label>
          <div>Allowed extensions (comma‑separated)</div>
          <input value={allowlist} onChange={e=>setAllowlist(e.target.value)} style={{ width:'100%', padding:'8px', borderRadius:8, background:'#111827', border:'1px solid #1f2937', color:'#e5e7eb' }} />
        </label>

        <label>
          <input type="checkbox" checked={includeSecrets} onChange={e=>setIncludeSecrets(e.target.checked)} />
          <span style={{ marginLeft: 8 }}>Include secrets (.env, keys, certs)</span>
        </label>

        <button onClick={mode==='picker'?runPicker:runMounted} disabled={loading} style={{ padding:'10px 14px', borderRadius:10, background:'#2563eb', border:'none', color:'white', fontWeight:600, cursor:'pointer' }}>
          {loading ? 'Packing…' : (mode==='picker' ? 'Pack (Local Picker)' : 'Pack (Mounted Path)')}
        </button>
      </div>

      {error && <p style={{ color:'#fca5a5', marginTop: 16 }}>Error: {error}</p>}
      {result && (
        <div style={{ marginTop: 24, padding: 16, background:'#0f172a', borderRadius:12, border:'1px solid #1f2937' }}>
          <div><b>File:</b> {result.file}</div>
          <div><b>Size:</b> {result.bytes} bytes</div>
          {result.savedTo && <div><b>Saved to:</b> {result.savedTo}</div>}
          {result.downloadUrl && <a href={`${apiBase}${result.downloadUrl}`} style={{ color:'#93c5fd', textDecoration:'underline' }}>Download</a>}
        </div>
      )}
    </div>
  )
}