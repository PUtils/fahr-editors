# Checks the Linguist package against this repository: run from the repository's root as `ruby linguist/check.rb`, or `make check-linguist`.
#   - each tm_scope is the scopeName of a grammar in textmate/, and the language's extensions and filenames are that grammar's fileTypes
#   - each language_id is what Linguist's script/update-ids computes from the name
#   - each language has samples in samples/<name>/, and each sample is one of its extensions or filenames
#   - the .fp heuristic says Fahr prover for every .fp sample, and not for GLSL
#   - with TREE_SITTER set, every sample parses with its tree-sitter grammar without an error
require 'yaml'
require 'json'
require 'digest'
require 'open3'

root = File.expand_path('..', __dir__)
langs = YAML.load_file(File.join(__dir__, 'languages.yml'))
grammars = Dir[File.join(root, 'textmate', '*.tmLanguage.json')].map { |f| JSON.parse(File.read(f)) }
problems = []
checks = 0
check = lambda { |ok, what| checks += 1; problems << what unless ok }

langs.each do |name, d|
  g = grammars.find { |x| x['scopeName'] == d['tm_scope'] }
  check.(g, "#{name}: no grammar in textmate/ has the scope #{d['tm_scope']}")
  kinds = Array(d['extensions']).map { |e| e.delete_prefix('.') } + Array(d['filenames'])
  check.(g && g['fileTypes'].sort == kinds.sort, "#{name}: #{kinds} are not the grammar's fileTypes #{g && g['fileTypes']}")
  id = Digest::SHA256.hexdigest(name).to_i(16) % (2**30 - 1)
  check.(d['language_id'] == id, "#{name}: language_id #{d['language_id']} is not script/update-ids' #{id}")
  check.(d['color'] =~ /\A#\h{6}\z/, "#{name}: colour #{d['color']} is not #RRGGBB")
  check.(%w[programming data markup prose].include?(d['type']), "#{name}: type #{d['type']}")
  samples = Dir[File.join(__dir__, 'samples', name, '**', '*')].select { |f| File.file?(f) }
  check.(!samples.empty?, "#{name}: no samples")
  samples.each do |s|
    base = File.basename(s)
    fits = Array(d['extensions']).include?(File.extname(base)) || (Array(d['filenames']).include?(base) && s.include?('/filenames/'))
    check.(fits, "#{name}: the sample #{base} is none of its extensions or filenames")
  end
end

rule = YAML.load_file(File.join(__dir__, 'heuristics.yml'))['disambiguations'].find { |x| x['extensions'] == ['.fp'] }
fp = Regexp.new(rule['rules'].find { |r| r['language'] == 'Fahr prover' }['pattern'])
Dir[File.join(__dir__, 'samples', 'Fahr prover', '*.fp')].each { |s| check.(File.read(s) =~ fp, "the .fp heuristic misses #{File.basename(s)}") }
glsl = ["!!ARBfp1.0\nTEMP r0;\nMOV result.color, r0;\nEND\n",
        "#version 120\nuniform sampler2D tex;\nvoid main() {\n    gl_FragColor = texture2D(tex, gl_TexCoord[0].st);\n}\n"]
glsl.each { |s| check.(s !~ fp, 'the .fp heuristic takes a GLSL program for Fahr prover') }

ts = ENV['TREE_SITTER']
if ts && !ts.empty?
  dirs = { 'Fahr' => 'fahr', 'fahr.config' => 'fahr_config', 'microFahr' => 'mfahr', 'nanoFahr assembly' => 'nfahr', 'Fahr prover' => 'fp' }
  dirs.each do |name, g|
    Dir[File.join(__dir__, 'samples', name, '**', '*')].select { |f| File.file?(f) }.each do |s|
      out, = Open3.capture2e(ts, 'parse', '--quiet', s, chdir: File.join(root, 'tree-sitter', "tree-sitter-#{g}"))
      check.(out !~ /ERROR|MISSING/, "#{File.basename(s)} does not parse with tree-sitter-#{g}: #{out.lines.first(3).join}")
    end
  end
end

if problems.empty?
  puts "linguist: #{checks} checks right"
else
  puts problems
  exit 1
end
