export const A = {
  programs: { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode', grok: 'Grok Build', cursor: 'Cursor', antigravity: 'Antigravity', ollama: 'Ollama' } as Record<string, string>,
  dock: {
    title: 'Agent Dock',
    summary: 'Show or hide the agent dock ({chord}): a terminal, Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity, Ollama and the Assistant with FormBlocks connected. Tabs keep running while it is hidden.',
    newTab: { title: 'New Terminal Tab', summary: 'Open a new shell tab in the agent dock.' },
    install: { title: 'Install {name}', summary: 'Run the maker\'s install command for {name} in a new tab of the agent dock, where you see the command and its output. FormBlocks opens {name} when it is done.' },
  },
};
