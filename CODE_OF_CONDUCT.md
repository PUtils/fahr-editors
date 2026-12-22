# Code of Conduct

This document says what Fahr editor support tries to be, what it does not try
to be, and where the maintainer's responsibility starts and stops. It is
written to be honest about limits rather than to make promises that cannot be
kept.

## 1. What this is, and its limits

This repository is editor tooling for the Fahr family — grammars, a language
server, a debug adapter and the editor packages that use them. It is ordinary
developer tooling: it reads your source files and talks to your editor, and it
has no special privileges beyond the ones your editor and the tools it runs
already have.

It is not where Fahr's safety guarantees live. The proven sandbox and the
formal guarantees are in the [nanoFahr](https://github.com/PUtils/nanoFahr)
and [Fahr](https://github.com/PUtils/Fahr) repositories; this tooling helps you
write Fahr, it does not run your programs under those guarantees.

There will be bugs. When one is known, the aim is to fix it to the best of the
maintainer's ability — a commitment to effort, not a guarantee of outcome, and
the licence provides the software as is, without warranty. If you find a
security issue, report it rather than publish it first; see
[SECURITY.md](SECURITY.md).

## 2. Openness

The source is open so you can read, rebuild and learn from it, and so that you
can make it work with whatever editor you use. Suggestions that come from
reading it are welcome.

## 3. No harm intended

No harm is intended with this project. It is developer tooling and nothing
else.

## 4. Conduct between people

Keep it about the work. Be straight with people, assume they mean well, and
argue about the code rather than about each other. Harassment and bad faith
are not welcome and are reason enough to be turned away. This is a small
project; there is no committee, and where there is a problem the maintainer can
actually influence, the maintainer will do what they believe is reasonable.

---

*This document describes intent and responsibility. Legal terms are in
[LICENSE](LICENSE), which takes precedence where the two touch the same
subject.*
