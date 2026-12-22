# Adding the Fahr family to GitHub Linguist

This folder holds what a pull request to [github-linguist/linguist](https://github.com/github-linguist/linguist) needs, so that the pull request
can be opened in one step once the languages qualify:

| File | Goes to, in linguist |
|---|---|
| `languages.yml` | `lib/linguist/languages.yml`: one entry per language, at its place in alphabetical order |
| `heuristics.yml` | `lib/linguist/heuristics.yml`: the `.fp` rule, among the disambiguations in order of extension |
| `samples/` | `samples/`: a folder per language, named as the language is |
| the grammars | `vendor/grammars/fahr-editors`, added by `script/add-grammar` from this repository's `textmate/` |

`make check-linguist` (or `ruby linguist/check.rb`) checks this folder against the repository: the scopes and file types against the grammars,
the ids against Linguist's rule, the samples against their languages and the tree-sitter grammars, and the `.fp` rule against the prover
files and GLSL.

## When: the usage bar

**Linguist does not add a language until it is in use across GitHub.** Its [CONTRIBUTING.md](https://github.com/github-linguist/linguist/blob/main/CONTRIBUTING.md)
asks for an extension used in hundreds of repositories (at the time of writing, about 200 unique `:user/:repo` repositories, not counting
forks or the language's own repositories), and closes pull requests for languages below it. Read the current wording when submitting: the
bar and how it is measured have changed before.

To measure it, GitHub code search, one extension at a time, counting distinct repositories outside PUtils:

```
path:*.fahr NOT is:fork NOT org:PUtils
path:*.mfahr NOT is:fork NOT org:PUtils
path:*.nfahr NOT is:fork NOT org:PUtils
path:*.fp theorem spec NOT is:fork NOT org:PUtils
```

Each language is judged on its own: Fahr can qualify before microFahr, nanoFahr assembly or the prover language does. A language that does
not yet qualify is left out of the pull request, with its samples, heuristic and entry.

## Steps

1. Fork and clone github-linguist/linguist, then set it up as its README says (`script/bootstrap`: Ruby, Bundler, and Docker or Go for the
   grammar compiler).
2. Add the grammars:

   ```bash
   script/add-grammar https://github.com/PUtils/fahr-editors
   ```

   This adds the repository as a submodule in `vendor/grammars/fahr-editors`, lists its scopes (`source.fahr`, `source.fahr-config`,
   `source.mfahr`, `source.nfahr`, `source.fp`) in `grammars.yml`, and writes its license file under `vendor/licenses/`. The repository is
   MIT licensed. The grammar compiler reads every grammar file in the repository; the same grammars are also in `editors/vscode/syntaxes`
   and `editors/sublime`. If it rejects a scope as defined twice, point the submodule at a commit, or a repository, that has the grammars
   only in `textmate/`, and run `script/add-grammar` again.
3. Add the entries from `languages.yml` to `lib/linguist/languages.yml`, each at its place in alphabetical order. Keep their `language_id`
   values: they are what `script/update-ids` computes from the names. `script/update-ids --check` confirms none is missing.
4. Add the `.fp` rule from `heuristics.yml` to `lib/linguist/heuristics.yml`, and a test for it to `test/test_heuristics.rb`, next to the
   others:

   ```ruby
   def test_fp_by_heuristics
     assert_heuristics({
       "Fahr prover" => all_fixtures("Fahr prover", "*.fp"),
       "GLSL" => all_fixtures("GLSL", "*.fp")
     })
   end
   ```

5. Copy `samples/` into linguist's `samples/`, keeping the folder names, which are the language names. A filename language keeps its sample
   under `filenames/`, as `samples/fahr.config/filenames/fahr.config`.
6. Run the checks:

   ```bash
   bundle exec rake samples
   bundle exec rake test
   script/list-grammars
   ```

   `rake samples` rebuilds the classifier's data from the samples; `script/list-grammars` updates `vendor/README.md`.
7. Open the pull request with linguist's template filled in: the code search links from above for each extension, with their counts; where
   each sample comes from and its license (below); and the grammar's repository and license.

## The choices

### Names

The names are the ones the grammars give: `Fahr`, `fahr.config`, `microFahr`, `nanoFahr assembly` and `Fahr prover`. `fahr.config` is a
file name used as a language name, as Linguist's `robots.txt` is.

### Colours

The three compilers' languages share one hue, as one family at three levels: Fahr at middle tone, microFahr, the level below it, lighter, and
nanoFahr assembly, the bottom, darkest. The prover language has its own hue, violet, as a different kind of language: it states and proves,
and runs nothing. `fahr.config` is a muted brown-grey, as data. Each colour was chosen as far as possible from every colour Linguist already
has. The distance is CIE76 ΔE in Lab space, where about 2.3 is the smallest difference people see:

| Language | Colour | Nearest existing colour | ΔE |
|---|---|---|---|
| Fahr | `#BB561B` | MATLAB | 11.9 |
| microFahr | `#F4B371` | Dogescript | 13.7 |
| nanoFahr assembly | `#652B15` | Yul | 13.2 |
| Fahr prover | `#5F1FAD` | Lambdapi | 15.0 |
| fahr.config | `#A38075` | Pro*C | 14.1 |

Measure them again when submitting, as Linguist gains languages.

### Ids

`language_id` is `SHA256(name) mod (2^30 - 1)`, as `script/update-ids` computes it. None of them was in use when they were computed:

| Language | language_id |
|---|---|
| Fahr | 988640702 |
| fahr.config | 790992327 |
| microFahr | 986079704 |
| nanoFahr assembly | 985135724 |
| Fahr prover | 240209715 |

### Ace modes

Ace has no mode for these languages, so the web editor shows them as `text`. nanoFahr assembly uses `assembly_x86`: Ace's assembly mode
colours `;` comments, labels and numbers, which nanoFahr assembly shares, and nothing it colours means something else in nanoFahr assembly.

### Types and aliases

`fahr.config` is `data`: it configures a build, and runs nothing. The others are `programming`. Each alias is the language's extension or
its lower-case name, as used in Markdown code fences.

### `.fp`

Linguist gives `.fp` to GLSL, for fragment programs. A Fahr prover file begins its items with `theorem`, `spec` or `example` at the start of
a line, which no GLSL or ARB program does; the rule picks Fahr prover only then, and leaves GLSL the default. It was checked against all the
prover files in nanoFahr's `prover/` folder and against linguist's own GLSL sample `shader.fp`.

## The samples

All are real files from the family's repositories, which are MIT licensed. Only `fahr.config` comes from the reference, as none of the
example programs' `fahr.config` files says anything yet:

| Sample | From |
|---|---|
| `Fahr/life.fahr`, `Fahr/sum_to.fahr` | PUtils/Fahr `examples/`, at 05041ad |
| `Fahr/geometry.ifahr` | PUtils/Fahr `examples/modules/geometry.ifahr`, at 05041ad |
| `fahr.config/filenames/fahr.config` | PUtils/Fahr `docs/grammar.md`, the example under `fahr.config`, at 05041ad |
| `microFahr/life.mfahr` | PUtils/microFahr `examples/life.mfahr`, at bfac28c |
| `nanoFahr assembly/sieve.nfahr`, `gcd.nfahr` | PUtils/nanoFahr `examples/`, at 2fc698b |
| `Fahr prover/isolation.fp` | PUtils/nanoFahr `prover/isolation.fp`, at 2fc698b |

Linguist asks for samples as they are found in use; when submitting, newer versions of these files, or files from repositories outside
PUtils, are as good or better.
