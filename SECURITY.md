# Security policy

## Reporting

**Use GitHub's private vulnerability reporting:**
<https://github.com/PUtils/fahr-editors/security/advisories/new>

That is the only private channel. No email address is published, because the
maintainer works under a pseudonym and an address would undo that — this is
not an oversight and there is no better address to ask for.

**Do not open a public issue for a vulnerability.** Report it rather than
publish it first; that sentence is also in
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and this is the mechanism behind it.

Useful in a report, roughly in order of how much it helps:

- what an attacker gets, stated as a capability — gets the language server or
  debug adapter to run code or read files it should not when it opens a Fahr
  project, crashes on a crafted source file, reaches outside the workspace
- the version or commit, and which editor and package
- steps, or a file, or a few lines that reproduce it
- what you think the fix is, if you have a view

A file that reproduces a crash is worth more than a description of one.

### What to expect

One person maintains this, in their own time, so what is promised here is
effort rather than a schedule: an acknowledgement within a week, and an honest
answer rather than silence. You will be credited in the advisory unless you
would rather not be, and pseudonyms are fine here too. Please hold off on
publishing until a fix is out, or until it is clear one is not coming.


## Supported versions

This tooling is pre-1.0 and under active development. There is no stable
release yet; fixes land on `main`, and nothing is backported.


## In scope

This repository is editor tooling, so the risks are the tooling's, not the
language's guarantees:

- **The language server and the debug adapter.** Opening a Fahr project or
  stepping a program should never let a crafted file or project make the
  server or adapter execute code, read files outside the workspace, or reach
  the network unexpectedly.
- **Parsing Fahr sources.** A crafted `.fahr`, `.ifahr`, `.mfahr`, `.nfahr`,
  `fahr.config` or prover file that crashes a parser or corrupts memory in the
  tooling.
- **The editor packages** themselves — anything that makes installing or using
  one do something it should not on your machine.

The proven sandbox and the language's formal guarantees are **not** this
repository's concern; report those against
[nanoFahr](https://github.com/PUtils/nanoFahr) or
[Fahr](https://github.com/PUtils/Fahr).


## Out of scope

- **Unfinished, work-in-progress features.** The README says this is not
  finished; an incomplete feature is a roadmap item, not a vulnerability.
- **Your editor's own behaviour**, and the behaviour of other extensions you
  have installed.
- **Missing hardening or best practices** with no demonstrated impact, and raw
  scanner output with no analysis behind it.
- **Social engineering, physical access, and compromise of the maintainer's
  own accounts.**
