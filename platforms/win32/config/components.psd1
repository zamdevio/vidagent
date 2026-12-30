# GENERATED from packages/manifest/components.json - do not hand-edit.
# Regenerate: bun run manifest:gen
@{
    core = @(
        @{
            label = 'Node.js'
            verifyArgs = '--version'
            id = 'node'
            installers = @(
                @{
                    id = 'OpenJS.NodeJS.LTS'
                    type = 'winget'
                },
                @{
                    id = 'nodejs-lts'
                    type = 'choco'
                }
            )
            kind = 'tool'
        }
        @{
            label = 'uv'
            verifyArgs = '--version'
            id = 'uv'
            installers = @(
                @{
                    type = 'uvscript'
                },
                @{
                    id = 'astral-sh.uv'
                    type = 'winget'
                }
            )
            kind = 'tool'
        }
        @{
            label = 'ffmpeg'
            verifyArgs = '-version'
            id = 'ffmpeg'
            installers = @(
                @{
                    id = 'Gyan.FFmpeg'
                    type = 'winget'
                },
                @{
                    type = 'ffmpegzip'
                }
            )
            kind = 'tool'
        }
        @{
            label = 'OpenCode V2'
            id = 'opencode'
            kind = 'opencode'
        }
        @{
            id = 'cuthol'
            kind = 'npm'
            setupArgs = @(
                'setup',
                '--agent',
                'opencode',
                '--apply'
            )
            pkg = 'cuthol'
            label = 'Cuthol'
            mcp = @{
                command = @(
                    'node',
                    '<cutholBin>'
                )
            }
        }
    )
    optional = @(
        @{
            id = 'opencode'
            label = 'OpenCode CLI - brain lane A (built-in free-lane + native opencode-go)'
            kind = 'opencode'
            default = $true
        }
        @{
            label = 'ocproxy hub - brain lane B (free-lane opt-in, opencode-go, any provider; feeds claude/codex too)'
            id = 'ocproxy'
            kind = 'ocproxy'
        }
        @{
            label = 'Local speech - parakeet transcription (no API key)'
            id = 'speech'
            kind = 'speech'
        }
        @{
            id = 'agentcut'
            kind = 'npm'
            pkg = 'agentcut'
            default = $true
            label = 'agentcut - visual timeline studio'
            mcp = @{
                command = @(
                    'cmd',
                    '/c',
                    'agentcut',
                    'mcp'
                )
            }
        }
        @{
            id = 'kinocut'
            kind = 'uvx'
            default = $true
            label = 'Kinocut - 87 guardrailed editing tools'
            verify = @{
                args = @(
                    '--from',
                    'kinocut',
                    'kino',
                    '--version'
                )
                exe = 'uvx'
            }
            mcp = @{
                command = @(
                    'uvx',
                    '--from',
                    'kinocut',
                    'kino',
                    '--mcp'
                )
            }
        }
        @{
            image = 'ghcr.io/natyavidhan/yabbe'
            container = 'yabbe'
            kind = 'docker'
            id = 'yabbe'
            label = 'YABBE - heavy editor (auto-installs Docker Desktop if missing)'
            port = '8000:8000'
            mcp = @{
                command = @(
                    'uvx',
                    '--from',
                    'git+https://github.com/natyavidhan/yabbe-mcp',
                    'yabbe-mcp'
                )
                env = @{
                    YABBE_URL = 'http://localhost:8000'
                }
            }
            dockerWinget = 'Docker.DockerDesktop'
            volume = 'yabbe-data'
        }
        @{
            label = 'OpenCode Desktop app (GUI)'
            url = 'https://opencode.ai/update/api/latest/desktop/opencode/opencode-desktop-win-x64.exe'
            id = 'desktop'
            kind = 'desktop'
        }
        @{
            label = 'Claude Code CLI driver - agentcut Studio chat via anthropic-format lanes'
            id = 'claudedriver'
            kind = 'claudedriver'
        }
        @{
            label = 'Codex CLI driver - agentcut Studio chat via openai-compatible lanes (freeai/ocproxy)'
            id = 'codexdriver'
            kind = 'codexdriver'
        }
    )
    apps = @(
        @{
            label = 'OpenCode CLI (V2 + old V1 leftovers)'
            id = 'occli'
            checkCmd = 'opencode'
            kind = 'occli'
        }
        @{
            id = 'ocdesk'
            kind = 'nsis'
            regMatch = 'OpenCode'
            label = 'OpenCode Desktop app'
            procMatch = 'opencode-desktop'
            match = 'opencode'
            dir = '~\AppData\Local\Programs\ai.opencode.desktop'
        }
        @{
            label = 'Cuthol'
            pkg = 'cuthol'
            id = 'cuthol'
            checkCmd = 'cuthol'
            kind = 'npm-uninstall'
        }
        @{
            label = 'agentcut'
            pkg = 'agentcut'
            id = 'agentcut'
            checkCmd = 'agentcut'
            kind = 'npm-uninstall'
        }
        @{
            label = 'Kinocut (uv cache)'
            pkg = 'kinocut'
            id = 'kinocut'
            checkCmd = 'uv'
            kind = 'uv-cache'
        }
        @{
            label = 'Local speech engine files'
            paths = @(
                '~\AppData\Local\cuthol',
                '~\.cache\cuthol'
            )
            id = 'speech'
            kind = 'paths'
        }
        @{
            label = 'YABBE (Docker container + volume)'
            volume = 'yabbe-data'
            id = 'yabbe'
            container = 'yabbe'
            kind = 'docker-remove'
        }
        @{
            checkCmd = 'ffmpeg'
            id = 'ffmpeg'
            kind = 'winget-uninstall'
            regMatch = 'FFmpeg'
            label = 'ffmpeg'
            paths = @(
                '~\AppData\Local\ffmpeg'
            )
            winget = 'Gyan.FFmpeg'
        }
        @{
            label = 'uv'
            checkCmd = 'uv'
            id = 'uvtool'
            winget = 'astral-sh.uv'
            kind = 'uv-remove'
        }
        @{
            checkCmd = 'node'
            id = 'node'
            kind = 'winget-uninstall'
            regMatch = 'Node.js'
            label = 'Node.js (WARNING: other apps may need it!)'
            confirm = $true
            winget = 'OpenJS.NodeJS.LTS'
        }
        @{
            checkCmd = 'docker'
            id = 'dockerapp'
            kind = 'winget-uninstall'
            regMatch = 'Docker Desktop'
            label = 'Docker Desktop (if setup installed it for YABBE)'
            confirm = $true
            winget = 'Docker.DockerDesktop'
        }
        @{
            label = 'ocproxy (local proxy hub)'
            id = 'ocproxy'
            checkCmd = 'ocproxy'
            kind = 'ocproxy'
        }
        @{
            label = 'Claude Code CLI driver (agentcut Studio chat)'
            id = 'claudedriver'
            checkCmd = 'claude'
            kind = 'claudedriver'
        }
        @{
            label = 'Codex CLI driver (agentcut Studio chat)'
            id = 'codexdriver'
            checkCmd = 'codex'
            kind = 'codexdriver'
        }
    )
    data = @(
        @{
            label = 'OpenCode config + data (settings, sessions, MCP config)'
            paths = @(
                '~\.config\opencode',
                '~\.local\share\opencode'
            )
            id = 'occfg'
            kind = 'paths'
        }
        @{
            label = 'agentcut workspace (your projects!)'
            paths = @(
                '~\Agentcut'
            )
            id = 'acws'
            kind = 'paths'
        }
    )
}
