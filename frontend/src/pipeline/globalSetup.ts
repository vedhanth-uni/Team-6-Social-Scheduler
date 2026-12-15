/// <reference types="node" />
// starts the real FastAPI backend (backend/tests/pipeline_server.py) before the pipeline tests
// and stops it afterwards. needs the backend's python packages: create backend/.venv first
// (see the README), or point PIPELINE_PYTHON at any python that has them installed.
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const PORT = 8765;

function findPython(backendDir: string): string {
    if (process.env.PIPELINE_PYTHON) return process.env.PIPELINE_PYTHON;
    for (const rel of ['.venv/bin/python', '.venv/Scripts/python.exe', 'venv/bin/python']) {
        const p = path.join(backendDir, rel);
        if (existsSync(p)) return p;
    }
    return 'python3';
}

export default async function setup() {
    process.env.TZ = 'America/New_York'; // the tests assume a fixed timezone, whatever machine they run on

    const backendDir = path.resolve(process.cwd(), '../backend');
    const python = findPython(backendDir);
    let output = '';
    const server: ChildProcess = spawn(
        python, [path.join(backendDir, 'tests', 'pipeline_server.py'), '--port', String(PORT)],
        { cwd: backendDir, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    server.stdout?.on('data', (d) => { output += d; });
    server.stderr?.on('data', (d) => { output += d; });

    let exited = false;
    server.on('exit', () => { exited = true; });

    const deadline = Date.now() + 40000;
    for (;;) {
        if (exited) throw new Error(`The test backend stopped at startup (python: ${python}).\n${output}`);
        try {
            if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break;
        } catch { /* not up yet */ }
        if (Date.now() > deadline) {
            server.kill();
            throw new Error(`The test backend did not start within 40s (python: ${python}).\n${output}`);
        }
        await new Promise((r) => setTimeout(r, 250));
    }

    return () => { server.kill(); };
}
