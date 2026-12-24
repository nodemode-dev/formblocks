# Manual: Agents and the Assistant

You can ask a language model or an agent program to build for you. Everything it does can be undone with Ctrl+Z.

**The quick way:** turn on the Assistant in Preferences, **Providers**, choose a provider, save its key, then open **Window**, **Assistant** and say what to build. The full text is in `docs/MANUAL.md`, "The agent dock".

## Providers

Preferences, **Providers** (also Edit, **Providers...**) chooses the language model the Assistant uses: OpenCode, OpenCode Go, Anthropic, OpenAI, xAI, Google, OpenRouter, Ollama, LM Studio, or a provider of your own with its address, key and model, typed or picked from its model list. Keys stay in the system keychain, or an encrypted file only you can read, and go only to their provider.

## The Assistant

A tab in the agent dock (Window, **Assistant**). It is off until you turn it on in Providers. Ask it to build or change something; the model changes your model only through FormBlocks' own commands, each one an undo step.

## The agent dock (Ctrl+J)

A panel at the bottom or the right of the window, with:

- **Chat** for Claude Code, and terminal tabs for **Claude Code**, **Codex**, **OpenCode**, **Grok Build**, **Cursor** and **Antigravity**, each your own install, connected to FormBlocks with a token of its own that ends when the tab closes.
- **Ollama**, running the model chosen for it.
- The **Assistant**, a plain shell, and a read-only **Outside agents** tab logging every outside call.

A program that is not installed gets an **Install** button that runs its maker's installer in a dock tab, with the command shown. Nothing is installed until you click.

## Outside agents

A program started outside the window (for example `./formblocks claude` in your terminal) reads the model freely. Before it changes the model or writes a file, the window asks: **Deny**, **Allow once** or **Always allow any agent named X**. The dock's More agents menu has **Outside agents** for the standing choice: ask each time, allow every outside agent, or block every agent. An agent can never agree to the parts library download for you.

## Related

[[User-Manual]] · [[Manual-Settings]] · [[Agents-and-MCP]] (for developers)
