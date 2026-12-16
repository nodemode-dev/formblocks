# Security policy

## Supported versions

Security fixes go into the newest release. Please update before reporting, and check whether the problem is still there.

| Version | Supported |
| --- | --- |
| The latest release | Yes |
| Anything older | No |

## Reporting a vulnerability

**Do not open a public issue for a security problem.** Use GitHub's private reporting instead: on the repository's **Security** tab, choose **Report a vulnerability**. Include what you found, the steps to reproduce it, the version and platform, and what an attacker could do with it.

You can expect an acknowledgement within a week. We will keep you informed while it is fixed and credit you in the release notes, unless you would rather not be named.

## What counts

FormBlocks runs on your own computer, so what matters most are the ways something outside it could get in:

- **The engine** binds to 127.0.0.1 (port 8410 from source) and asks every request that changes something for the window's key. Anything that makes it reachable from another computer, or lets a web page you visit call it, is a vulnerability.
- **Agents**: the MCP server (`./formblocks mcp`) and the command line (`./formblocks cli`) doing anything a command's description and its read-only mark do not allow.
- **The agent dock**: its terminal and agent tabs. A tab's key reaching anything but the MCP server, a key outliving its tab, or the window's own key reaching a program's environment or command line.
- **Files**: a model file (`.fblk`, `.ldr`, `.mpd`, `.dat`), the parts library archive or a library folder that, when read or unpacked, crashes the engine, exhausts memory or writes outside the folder it belongs in; and an outside agent reading or writing a file without the person's approval in the window.
- **The parts library fetch** starting without the person's own consent, or fetching anything but the library the consent names.
- **Provider keys**: a key reaching a log, a response, a child program's environment, or any address but its own provider's (over https, or to this computer); a key kept in plain text; a key that does not decrypt being treated as missing. Keys live in the system keychain, or where none answers in an AES-GCM file only you can read with its key kept apart from it, and on Android sealed with a key from the Android Keystore.
- **Android**: a file taken from another app by anything but a `content:` address, or past the size cap; the engine's window key or engine address reaching a page that is not the engine's own; another app reading the engine provider without FormBlocks' signing key.

Bugs that need someone to already control your computer, or to run a modified build, are ordinary bugs: please open an issue for those.

## What FormBlocks sends over the network

Nothing, unless you ask. FormBlocks has no account, no telemetry and no update check of its own. The one server it reaches is `library.ldraw.org`, only to fetch the parts library after your consent, to show the archive's size on the library card, or when you choose Check for an update. When an agent program in the dock is missing, the dock shows the line that installs it; FormBlocks never runs that line. A program you start in a tab talks to its own service as it does anywhere. With the Assistant turned on, your question and the tools' answers go to the language model provider you chose in Preferences, Providers, at the address shown there, and asking for its model list goes there too. A request from FormBlocks itself to any address but 127.0.0.1, `library.ldraw.org` and the provider you chose, or to them without your asking, is a vulnerability.
