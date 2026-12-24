// Shared helpers behind every style's run.mjs. The same file is in every AI Quest style: do not edit it per style.
//
//   import {create} from './aiquest/run-lib.mjs';
//   const k = create(root, {pyMin: 10, pyMax: 12});
//
// Why it exists: in AI Quest Studio the Node packages of all styles live one folder up (styles/node_modules) and
// .venv is a link to a shared environment. So nothing may point at <project>/node_modules/... directly: packages
// are looked up the way Node does it (here, then every folder above), and Python is always .venv's.
import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const win = process.platform === 'win32';
export const STANDIN_NOTE = 'STAND-IN VOICE in this video: for drafts and tests only. Replace it with a real voice before publishing.';

export function create(root, cfg = {}) {
  const pyMin = cfg.pyMin ?? 10;
  const pyMax = cfg.pyMax ?? 12;
  const venvPy = path.join(root, '.venv', win ? 'Scripts' : 'bin', win ? 'python.exe' : 'python');
  const inStudio = process.env.AIQUEST_STUDIO === '1';

  /** A command line through the shell (npm is a shell script on Windows). */
  const sh = (line, opt = {}) => spawnSync(line, {shell: true, stdio: 'inherit', cwd: root, ...opt});
  /** A program with an argument list, no shell: safe with spaces in paths. */
  const run = (cmd, args, opt = {}) => spawnSync(cmd, args, {stdio: 'inherit', cwd: root, ...opt});
  const quiet = (cmd, args, opt = {}) => {
    const r = spawnSync(cmd, args, {encoding: 'utf8', cwd: root, ...opt});
    return r.status === 0 ? `${r.stdout || ''}${r.stderr || ''}`.trim() : null;
  };
  const die = (msg) => {
    console.error(`\n${msg}`);
    process.exit(1);
  };
  const must = (r, what) => {
    if (r.status !== 0) die(`FAILED: ${what} (exit code ${r.status ?? 'none'}). Read the lines above this one for the reason.`);
    return r;
  };

  /** Node 20.19 or newer, or 22.12 or newer: three.js and playwright-core need it. */
  function nodeCheck() {
    const [maj, min] = process.versions.node.split('.').map(Number);
    const ok = (maj === 20 && min >= 19) || (maj === 22 && min >= 12) || maj >= 23;
    return {ok, version: process.versions.node, want: 'Node.js 20.19 or newer (22.12 or newer on Node 22)'};
  }

  /** Folder of an installed package, searched from the project upwards, as Node does. null when it is missing. */
  function findPkg(name) {
    let dir = root;
    for (;;) {
      const p = path.join(dir, 'node_modules', ...name.split('/'));
      if (fs.existsSync(p)) return p;
      const up = path.dirname(dir);
      if (up === dir) return null;
      dir = up;
    }
  }
  const BINS = {
    remotion: ['@remotion/cli', 'remotion-cli.js'],
    tsc: ['typescript', 'bin/tsc'],
    esbuild: ['esbuild', 'bin/esbuild'],
    tsx: ['tsx', 'dist/cli.mjs'],
  };
  /** Full path of a package's command file ('remotion', 'tsc', 'esbuild', 'tsx'), or null. Run it with node(). */
  function bin(name) {
    const [pkg, rel] = BINS[name] ?? [];
    const dir = pkg && findPkg(pkg);
    const file = dir && path.join(dir, ...rel.split('/'));
    return file && fs.existsSync(file) ? file : null;
  }
  const needBin = (name) => bin(name) ?? die('The packages are not installed yet. Run: node run.mjs setup');
  const node = (script, args = [], opt = {}) => run(process.execPath, [script, ...args], opt);
  /** `remotion <args>` with the project's own Remotion, wherever node_modules is. */
  const remotion = (args, opt = {}) => node(needBin('remotion'), args, opt);

  function findPython() {
    const order = [12, 11, 10, 13].filter((m) => m >= pyMin && m <= pyMax);
    const tries = win
      ? [...order.map((m) => ['py', [`-3.${m}`]]), ['python', []], ['python3', []]]
      : [...order.map((m) => [`python3.${m}`, []]), ['python3', []], ['python', []]];
    let other = null;
    for (const [cmd, pre] of tries) {
      const v = quiet(cmd, [...pre, '--version']);
      const m = v && v.match(/Python (\d+)\.(\d+)\.?(\d*)/);
      if (!m) continue;
      const found = {cmd, pre, version: `${m[1]}.${m[2]}${m[3] ? '.' + m[3] : ''}`, ok: Number(m[1]) === 3 && Number(m[2]) >= pyMin && Number(m[2]) <= pyMax};
      if (found.ok) return found;
      other = other || found;
    }
    return other;
  }
  const pyRange = `Python 3.${pyMin} to 3.${pyMax}`;
  const pyEnv = (extra = {}) => ({...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8', AIQUEST_NODE: process.execPath, ...extra});
  const hasVenv = () => fs.existsSync(venvPy);
  const py = (args, opt = {}) => {
    if (!hasVenv()) die('The Python environment (.venv) is not there yet. Run: node run.mjs setup');
    return run(venvPy, args, {...opt, env: pyEnv(opt.env)});
  };
  /** true when the project's Python can import all of these modules, e.g. pyCan('numpy, cv2'). */
  const pyCan = (modules) => hasVenv() && quiet(venvPy, ['-c', `import ${modules}`], {env: pyEnv()}) !== null;

  /** The project's Node packages. In AI Quest Studio the studio installs them once for all styles. */
  function installNode() {
    if (inStudio) return console.log('    (AI Quest Studio installs the Node packages once for all styles)');
    // `npm ci` deletes node_modules, and with it the browser Remotion downloaded into node_modules/.remotion
    // (a 130 MB download). Set it aside and put it back, so a second setup or an update does not fetch it again.
    const browser = path.join(root, 'node_modules', '.remotion');
    const aside = path.join(root, '.remotion-keep');
    let kept = false;
    try {
      if (fs.existsSync(browser)) {
        fs.rmSync(aside, {recursive: true, force: true});
        fs.renameSync(browser, aside);
        kept = true;
      }
    } catch {
      kept = false;
    }
    const r = sh(`npm ${fs.existsSync(path.join(root, 'package-lock.json')) ? 'ci' : 'install'} --no-fund --no-audit`);
    if (kept) {
      try {
        fs.mkdirSync(path.join(root, 'node_modules'), {recursive: true});
        if (fs.existsSync(browser)) fs.rmSync(aside, {recursive: true, force: true});
        else fs.renameSync(aside, browser);
      } catch {
        fs.rmSync(aside, {recursive: true, force: true});
      }
    }
    must(r, 'npm install');
  }
  /** .venv plus the given requirements files. Other OpenCV builds are removed first: two of them break each other. */
  function installPython(files) {
    const p = findPython();
    if (!hasVenv()) {
      if (!p || !p.ok) die(`${pyRange} was not found. Install Python 3.12 from https://www.python.org/downloads/ (on Windows tick "Add python.exe to PATH"), open a new terminal, run this again.`);
      must(run(p.cmd, [...p.pre, '-m', 'venv', '.venv']), 'creating .venv');
    }
    const text = files.map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
    if (/^opencv-contrib-python\b/m.test(text)) {
      const have = quiet(venvPy, ['-m', 'pip', 'list', '--disable-pip-version-check', '--format=freeze']) ?? '';
      const old = ['opencv-python-headless', 'opencv-python', 'opencv-contrib-python-headless'].filter((n) => new RegExp(`^${n}==`, 'mi').test(have));
      if (old.length) {
        console.log(`    removing ${old.join(', ')} (replaced by opencv-contrib-python; two OpenCV packages break each other)`);
        must(py(['-m', 'pip', 'uninstall', '-y', '--disable-pip-version-check', ...old, 'opencv-contrib-python']), 'removing the old OpenCV');
      }
    }
    for (const f of files) must(py(['-m', 'pip', 'install', '--disable-pip-version-check', '-r', f]), `pip install -r ${f}`);
  }

  /** Print the check table. rows: [name, ok, detail, hint]; optional rows never count as missing.
   *  The last line is machine-readable for AI Quest Studio: CHECK_JSON {...}. */
  function report(rows, optional = [], doneHint = 'Make the example video: node run.mjs example') {
    console.log('\nSetup check\n-----------');
    for (const [name, ok, ver, hint] of rows) console.log(`${ok ? '[found]  ' : '[missing]'} ${name}${ver ? '  ' + ver : ''}${ok ? '' : '   -> ' + hint}`);
    for (const [name, ok, ver, hint] of optional) console.log(`${ok ? '[found]  ' : '[optional]'} ${name}${ver ? '  ' + ver : ''}${ok ? '' : '   -> ' + hint}`);
    const missing = rows.filter((r) => !r[1]).map((r) => r[0]);
    console.log(missing.length ? `\nMissing: ${missing.join('; ')}.` : `\nEverything is here. ${doneHint}`);
    console.log(`CHECK_JSON ${JSON.stringify({ok: missing.length === 0, missing, optional: optional.filter((r) => !r[1]).map((r) => r[0])})}`);
    return missing;
  }
  /** The rows every style has: Node and Python. */
  function baseRows() {
    const n = nodeCheck();
    const p = findPython();
    return {
      p,
      rows: [
        [n.want, n.ok, n.version, 'install the LTS version from https://nodejs.org'],
        [pyRange, !!(p && p.ok) || hasVenv(), p ? p.version : '', 'install Python 3.12 from https://www.python.org/downloads/'],
      ],
    };
  }

  const slugOf = (s, re = /^[a-z][a-z0-9]*$/, hint = 'lower-case letters and digits, starting with a letter') => {
    if (!s || !re.test(s)) die(`Give the video's short name: ${hint}. Example: node run.mjs make myvideo`);
    return s;
  };

  // ---- the log of a long command: out/<slug>/make.log, STEP n/N, then DONE <path> or FAILED at: <step> ----
  const stamp = () => new Date().toTimeString().slice(0, 8);
  function openLog(slug, total, file = 'make.log') {
    const dir = path.join(root, 'out', slug);
    fs.mkdirSync(dir, {recursive: true});
    const logPath = path.join(dir, file);
    fs.writeFileSync(logPath, '');
    const t0 = Date.now();
    let n = 0;
    let current = 'start';
    const say = (line = '') => {
      console.log(line);
      fs.appendFileSync(logPath, line + '\n');
    };
    const log = {
      path: logPath,
      say,
      step(name) {
        n += 1;
        current = name;
        say(`\nSTEP ${n}/${total}: ${name}  [${stamp()}]`);
      },
      /** Run a program, copying what it prints into the log. Frame counters are thinned so the log stays readable.
       *  Returns a promise of the exit code; with must: true (the default) a failure ends the command. */
      exec(cmd, args, opt = {}) {
        say(`> ${[path.basename(cmd), ...args].join(' ')}`);
        return new Promise((resolve) => {
          const child = spawn(cmd, args, {cwd: root, env: opt.env ?? pyEnv(), stdio: ['ignore', 'pipe', 'pipe']});
          let buf = '';
          const take = (chunk) => {
            buf += chunk.toString('utf8');
            const lines = buf.split(/\r?\n|\r/);
            buf = lines.pop();
            for (const raw of lines) {
              const line = raw.trimEnd();
              if (!line) continue;
              const m = line.match(/(Rendered|Encoded|Stitched) (\d+)\/(\d+)/);
              if (m && Number(m[2]) % 30 && m[2] !== m[3]) continue;
              say('  ' + line);
              opt.onLine?.(line);
            }
          };
          child.stdout.on('data', take);
          child.stderr.on('data', take);
          child.on('error', (e) => (opt.must === false ? resolve(1) : log.fail(`could not start ${cmd}: ${e.message}`)));
          child.on('close', (code) => {
            if (buf.trim()) say('  ' + buf.trimEnd());
            if (code !== 0 && opt.must !== false) log.fail(`the command above ended with exit code ${code}`);
            resolve(code);
          });
        });
      },
      py: (args, opt) => log.exec(venvPy, args, opt),
      node: (script, args = [], opt) => log.exec(process.execPath, [script, ...args], opt),
      remotion: (args, opt) => log.exec(process.execPath, [needBin('remotion'), ...args], opt),
      done(file2, extra = '') {
        const rel = path.relative(root, file2).split(path.sep).join('/');
        say(`\nDONE ${rel}  (made in ${Math.round((Date.now() - t0) / 1000)} s)${extra ? '. ' + extra : ''}`);
      },
      fail(why) {
        say(`\nFAILED at: ${current}\n${why}`);
        process.exit(1);
      },
    };
    return log;
  }

  /** `node run.mjs status <slug> [lines]`: the last log lines and one STATE line. */
  function status(slug, count = 12, file = 'make.log') {
    const logPath = path.join(root, 'out', slug, file);
    if (!fs.existsSync(logPath)) {
      console.log(`No log yet for ${slug} (out/${slug}/${file}).\n\n----\nSTATE: NOT STARTED. Nothing has been made for ${slug}.`);
      return 'NOT STARTED';
    }
    const lines = fs.readFileSync(logPath, 'utf8').split(/\r?\n/).filter(Boolean);
    const quietFor = Math.round((Date.now() - fs.statSync(logPath).mtimeMs) / 1000);
    const step = [...lines].reverse().find((l) => l.startsWith('STEP ')) ?? 'not started';
    const frame = [...lines].reverse().find((l) => /(Rendered|Encoded) \d+\/\d+/.test(l))?.match(/(?:Rendered|Encoded) (\d+)\/(\d+)/);
    const done = [...lines].reverse().find((l) => l.startsWith('DONE '));
    const failed = lines.find((l) => l.startsWith('FAILED at:'));
    const last = lines[lines.length - 1] ?? '';
    console.log(lines.filter((l) => !/^\s*(Rendered|Encoded|Stitched) \d+\/\d+/.test(l)).slice(-Number(count)).join('\n'));
    console.log('\n----');
    let state = 'RUNNING';
    if (failed) state = 'FAILED';
    else if (done) state = 'FINISHED';
    else if (last.startsWith('PREPARED')) state = 'PREPARED';
    if (state === 'FINISHED') console.log(`STATE: FINISHED. ${done}`);
    else if (state === 'FAILED') console.log(`STATE: FAILED. ${failed}. The reason is in the lines above.`);
    else if (state === 'PREPARED') console.log('STATE: PREPARED for stills (no video was rendered by this run).');
    else {
      const rendering = frame && frame[1] !== frame[2];
      console.log(`STATE: RUNNING. ${step.replace(/\s+\[.*$/, '')}${rendering ? `, frame ${frame[1]} of ${frame[2]} (${Math.round((100 * frame[1]) / frame[2])}%)` : ''}. The log was last written ${quietFor} s ago${quietFor > 300 ? ': nothing for 5 minutes, it may have stopped' : ''}.`);
    }
    return state;
  }

  /** Print the speed check's result. The last line is machine-readable for AI Quest Studio: SPEED_JSON {...}.
   *  secPerVideoSec: render seconds for one second of finished video, measured here. */
  function speedReport({graphics = null, software = false, secPerVideoSec, exampleSeconds, typicalSeconds, note = ''}) {
    const mins = (s) => {
      const m = (s * secPerVideoSec) / 60;
      return m < 1.5 ? 'about a minute' : `about ${Math.round(m)} minutes`;
    };
    if (graphics !== null) console.log(`Graphics device: ${graphics}. ${software ? 'This is software drawing (no graphics card is used): renders are slow.' : 'This is a graphics card.'}`);
    console.log(`Speed here: ${secPerVideoSec.toFixed(1)} s of rendering for one second of video.`);
    console.log(`ESTIMATE: the example (${Math.round(exampleSeconds)} s of video) takes ${mins(exampleSeconds)} to render here; a typical video (${Math.round(typicalSeconds)} s) ${mins(typicalSeconds)}.${note ? ' ' + note : ''}`);
    console.log(`SPEED_JSON ${JSON.stringify({graphics, software, secPerVideoSec: Number(secPerVideoSec.toFixed(2)), exampleMinutes: Number(((exampleSeconds * secPerVideoSec) / 60).toFixed(1)), typicalMinutes: Number(((typicalSeconds * secPerVideoSec) / 60).toFixed(1))})}`);
  }

  /** The command list: the // lines at the top of run.mjs. */
  const help = (metaUrl) => console.log(fs.readFileSync(fileURLToPath(metaUrl), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));

  return {root, win, venvPy, inStudio, sh, run, quiet, die, must, nodeCheck, findPkg, bin, needBin, node, remotion, findPython, pyRange, pyEnv, hasVenv, py, pyCan,
    installNode, installPython, report, baseRows, slugOf, openLog, status, speedReport, help, STANDIN_NOTE};
}
