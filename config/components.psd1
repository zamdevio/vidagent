@{
    # vidagent component manifest - SINGLE SOURCE OF TRUTH.
    # setup / uninstall / doctor / config all read from here.
    # Add a new component by adding an entry; every flow picks it up.
    # Paths use '~' as $env:USERPROFILE placeholder (PSD1 cannot reference env vars).

    core = @(
        @{ id = 'node';     label = 'Node.js';   kind = 'tool'; verifyArgs = '--version'
           installers = @(
               @{ type = 'winget'; id = 'OpenJS.NodeJS.LTS' },
               @{ type = 'choco';  id = 'nodejs-lts' }
           ) }
        @{ id = 'uv';       label = 'uv';        kind = 'tool'; verifyArgs = '--version'
           installers = @(
               @{ type = 'uvscript' },
               @{ type = 'winget'; id = 'astral-sh.uv' }
           ) }
        @{ id = 'ffmpeg';   label = 'ffmpeg';    kind = 'tool'; verifyArgs = '-version'
           installers = @(
               @{ type = 'winget'; id = 'Gyan.FFmpeg' },
               @{ type = 'ffmpegzip' }
           ) }
        @{ id = 'opencode'; label = 'OpenCode V2'; kind = 'opencode' }
        @{ id = 'cuthol';   label = 'Cuthol';    kind = 'npm'; pkg = 'cuthol'
           setupArgs = @('setup', '--agent', 'opencode', '--apply')
           mcp = @{ command = @('node', '<cutholBin>') } }
    )

    optional = @(
        @{ id = 'speech';   label = 'Local speech - parakeet transcription (no API key)'; kind = 'speech' }
        @{ id = 'agentcut'; label = 'agentcut - visual timeline studio'; kind = 'npm'; pkg = 'agentcut'; default = $true
           mcp = @{ command = @('cmd', '/c', 'agentcut', 'mcp') } }
        @{ id = 'kinocut';  label = 'Kinocut - 87 guardrailed editing tools'; kind = 'uvx'; default = $true
           verify = @{ exe = 'uvx'; args = @('--from', 'kinocut', 'kino', '--version') }
           mcp = @{ command = @('uvx', '--from', 'kinocut', 'kino', '--mcp') } }
        @{ id = 'yabbe';    label = 'YABBE - heavy editor (auto-installs Docker Desktop if missing)'; kind = 'docker'
           image = 'ghcr.io/natyavidhan/yabbe'; container = 'yabbe'; port = '8000:8000'; volume = 'yabbe-data'
           dockerWinget = 'Docker.DockerDesktop'
           mcp = @{ command = @('uvx', '--from', 'git+https://github.com/natyavidhan/yabbe-mcp', 'yabbe-mcp')
                   env = @{ YABBE_URL = 'http://localhost:8000' } } }
        @{ id = 'desktop';  label = 'OpenCode Desktop app (GUI)'; kind = 'desktop'
           url = 'https://opencode.ai/update/api/latest/desktop/opencode/opencode-desktop-win-x64.exe' }
        @{ id = 'ocproxy';  label = 'ocproxy - local proxy hub (multi-client + OpenCode free-lane)'; kind = 'ocproxy' }
        @{ id = 'claudedriver'; label = 'Claude Code CLI driver - agentcut Studio chat via anthropic-format lanes'; kind = 'claudedriver' }
        @{ id = 'codexdriver';  label = 'Codex CLI driver - agentcut Studio chat via openai-compatible lanes (freeai/ocproxy)'; kind = 'codexdriver' }
    )

    # uninstaller: apps/tools (checkCmd = quick presence probe for the GUI)
    apps = @(
        @{ id = 'occli';    label = 'OpenCode CLI (V2 + old V1 leftovers)'; kind = 'occli'; checkCmd = 'opencode' }
        @{ id = 'ocdesk';   label = 'OpenCode Desktop app'; kind = 'nsis'; match = 'opencode'
           procMatch = 'opencode-desktop'; dir = '~\AppData\Local\Programs\ai.opencode.desktop'
           regMatch = 'OpenCode' }
        @{ id = 'cuthol';   label = 'Cuthol'; kind = 'npm-uninstall'; pkg = 'cuthol'; checkCmd = 'cuthol' }
        @{ id = 'agentcut'; label = 'agentcut'; kind = 'npm-uninstall'; pkg = 'agentcut'; checkCmd = 'agentcut' }
        @{ id = 'kinocut';  label = 'Kinocut (uv cache)'; kind = 'uv-cache'; pkg = 'kinocut'; checkCmd = 'uv' }
        @{ id = 'speech';   label = 'Local speech engine files'; kind = 'paths'
           paths = @('~\AppData\Local\cuthol', '~\.cache\cuthol') }
        @{ id = 'yabbe';    label = 'YABBE (Docker container + volume)'; kind = 'docker-remove'
           container = 'yabbe'; volume = 'yabbe-data' }
        @{ id = 'ffmpeg';   label = 'ffmpeg'; kind = 'winget-uninstall'; winget = 'Gyan.FFmpeg'; checkCmd = 'ffmpeg'; regMatch = 'FFmpeg'
           paths = @('~\AppData\Local\ffmpeg') }
        @{ id = 'uvtool';   label = 'uv'; kind = 'uv-remove'; winget = 'astral-sh.uv'; checkCmd = 'uv' }
        @{ id = 'node';     label = 'Node.js (WARNING: other apps may need it!)'; kind = 'winget-uninstall'
           winget = 'OpenJS.NodeJS.LTS'; checkCmd = 'node'; regMatch = 'Node.js'; confirm = $true }
        @{ id = 'dockerapp'; label = 'Docker Desktop (if setup installed it for YABBE)'; kind = 'winget-uninstall'
           winget = 'Docker.DockerDesktop'; checkCmd = 'docker'; regMatch = 'Docker Desktop'; confirm = $true }
        @{ id = 'ocproxy';  label = 'ocproxy (local proxy hub)'; kind = 'ocproxy'; checkCmd = 'ocproxy' }
        @{ id = 'claudedriver'; label = 'Claude Code CLI driver (agentcut Studio chat)'; kind = 'claudedriver'; checkCmd = 'claude' }
        @{ id = 'codexdriver'; label = 'Codex CLI driver (agentcut Studio chat)'; kind = 'codexdriver'; checkCmd = 'codex' }
    )

    # uninstaller: data/settings (safe to remove, but they hold YOUR stuff)
    data = @(
        @{ id = 'occfg'; kind = 'paths'; label = 'OpenCode config + data (settings, sessions, MCP config)'
           paths = @('~\.config\opencode', '~\.local\share\opencode') }
        @{ id = 'acws';  kind = 'paths'; label = 'agentcut workspace (your projects!)'
           paths = @('~\Agentcut') }
    )
}
