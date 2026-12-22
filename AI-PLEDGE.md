# AI pledge: honesty about how this is built

This document states how Fahr editor support is built with AI, and what AI is
and is not in the tooling itself. It is written so that nobody has to guess.
Anyone who contributes acknowledges the AI use described here, and agrees to
the same honesty about their own.

## Definitions

**LLM**: a large language model, a model that generates text. It can be given
tools that let it operate a computer, and it can write large parts of a
codebase.

**AI** is used here as a general term for an LLM or other machine-learning
tool used while building the project.

**Contributor**: anyone who sends a change to the project, whether code, data
or documentation.

## AI use in the code

It is a fact that this tooling contains code written with the help of an LLM,
and it is not hidden. A large share of it was produced with AI tools, as were
many of the tests.

AI-written material is held to exactly the same standard as anything else: it
is built, run, tested and reviewed in the same way. The Code of Conduct, the
License and the CLA apply to it exactly as they apply to work typed by hand.
They apply to the **person** who used the tool, because an AI tool is a tool
and is not responsible for the actions of the person using it (see
Responsibility).

For the CLA this means: when you submit a change, you are its author for the
purposes of clause 7. You confirm that you hold the rights to it, and that the
terms of any AI tool you used do not conflict with the grants the CLA makes.

## Disclosure

Hiding AI use is the one thing this pledge rules out. If a substantial part of
a contribution was produced with AI, say so in the pull request. One line is
enough. Nobody is judged for using a tool. The point of saying so is that a
reviewer knows where to look harder.

## Responsibility

No harm is intended by using AI tools. If harm happens anyway, the person who
used the tool is responsible for it. You are responsible for what you submit,
and for reviewing the output before you submit it. "The model wrote it" is an
explanation. It is not an excuse.

## AI in the tooling itself

There is none. The grammars, language server, debug adapter and editor
packages contain no LLM and no neural network, and reach no AI service. AI is
used to help *build* this tooling; it is not a component *of* it, and nothing
it runs phones a model. If that ever changes — for example an optional
AI-assisted feature inside an editor package — it will be off by default and
said plainly here.

## Changes to this pledge

This pledge will change as the tools change. Changes are made in the open,
through the same history as the code, so what it said at any point can always
be checked.

---

This document describes intent and responsibility. Where it and another
document address the same subject and conflict, the other document takes
precedence.
