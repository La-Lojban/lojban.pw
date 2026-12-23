"""Generate English readings for SE conversions from local lexical sources."""
import csv
import json
import re
import sys
from pathlib import Path

site = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1] if len(sys.argv) > 1 else "../egglog-lojban")
folder = site / "data/learner"
prefixes = {2: "se", 3: "te", 4: "ve", 5: "xe"}


def read(name):
    return json.loads((folder / f"{name}.json").read_text())


roots = read("gismu")
known = roots | read("other") | read("experimental")
expected = {(word, place) for word, text in roots.items()
            for place in range(2, text.count("...") + 1)}
glosses = {}

# Only primary records. The other suffixes include translations for tags,
# adjectives and verbs. Preserve the first stagi2 (edible part, not plant).
for line in (source / "archive/jbofihe/places.dat").read_text().splitlines():
    match = re.fullmatch(r"([a-z']+)([2-5]):[A-Z];(.+)", line.strip())
    if not match:
        continue
    word, place, gloss = match.groups()
    key = word, int(place)
    if key in expected:
        # Single * marks the head word. Double ** denotes exponentiation.
        glosses.setdefault(key, gloss.replace("**", "^").replace("*", ""))

# TSV place keywords are sparse. Some describe a different argument
# (e.g. cfika2 = author, pilno2 = purpose). Only use reviewed root keys.
reviewed = set("""
bebna2 bevri2 bridi2 bridi3 canja2 canja3 cukta3 cukta4 cupra2 cusku2
cusku3 cusku4 detri2 detri3 detri4 dirce2 gerku2 jdima2 jdima3 jdima4
jerna2 jibri2 jinvi2 kelci2 krici2 mrilu2 nupre2 nupre3 pilji2 pilji3
tcidu2 tcidu3 tigni2 vasru2 zbasu2 zbasu3 zmadu4
""".split())
for name in ("gismu", "lujvo", "fuhivla", "experimental_gismu"):
    with (source / f"data/dictionaries/{name}.tsv").open(encoding="utf-8-sig") as file:
        for row in csv.DictReader(file, delimiter="\t"):
            word = row["word"]
            if word not in known:
                continue
            for place in prefixes:
                gloss = (row.get(f"placekeyword_{place}") or "").strip()
                if not gloss:
                    continue
                key = word, place
                if word in roots and (key not in expected or word + str(place) not in reviewed):
                    continue
                glosses[key] = gloss

# Fill missing places and reconcile source disagreements and fragmentary
# English with the predicate definitions. Each key names the original place.
overrides = set()
for line in """
carna4 point turned toward
cidro2 hydrogen content
cnisa2 lead content
dzena2 descendant
dzena3 ancestral relationship
kakne2 what someone can do or be
kijno2 oxygen content
klacpe2 person summoned
klacpe3 destination of the summons
klacpe4 form of the summons
kusru3 respect in which someone is cruel
lanbi3 constituent amino acids
lanme3 flock
margu2 mercury content
mensi3 sibling relationship
mintu3 standard of identity
nazbi3 nasal passages
posydu'a2 gift
posydu'a3 recipient of the gift
rijno2 silver content
rutni2 culture of the makers
sliri2 sulfur content
solji2 gold content
solri3 inhabitants of the planet
stagi3 plant with the edible part
tabno2 carbon content
tamji2 limb bearing the thumb or big toe
tamji3 individual with the thumb or big toe
tamsmi2 form or shape
tamsmi3 thing of similar form
tamsmi4 respect in which the forms are similar
tinci2 tin content
tirse2 iron content
tunka2 copper content
uffonmo2 material forming the foam
uffonmo3 material inside the bubbles
zinki2 zinc content
bangu2 language user
bangu3 content expressed in the language
bruna2 having a brother
citka2 food being eaten
crida2 tradition in which the mythical being appears
cusku2 words or signs expressed
cusku4 medium of expression
dunda2 gift
dunda3 recipient
gerku2 breed or species of dog
jibri2 person doing the job
mamta2 having a mother
mensi2 having a sister
patfu2 having a father
pendo2 having a friend
pilno2 tool
pilno3 purpose
ponse2 possession
sinma2 person or thing respected
stagi2 edible portion
tadji2 action for which the method is used
tcidu3 surface or document being read
tirna2 sound heard
valsi2 meaning of the word
valsi3 language of the word
viska2 thing seen
voksa2 having a voice
cmene2 person or thing bearing the name
cmene3 user of the name
ctuca2 learner or audience
ctuca3 content taught
ctuca4 subject taught
ctuca5 teaching method
cukta2 written work
cukta5 medium of the book
fuzme3 authority to whom someone is accountable
genja2 plant with the root
grute2 fruit-bearing organism
jbena2 parent giving birth
jmina2 thing added
jmina3 thing added to
klama3 starting point
klama5 means of travel
lisri2 event recounted in the story
prami2 loved one
tavla2 person addressed
tavla3 topic of conversation
vecnu3 buyer
zdani2 resident
pronabi2 deity of the prophet
pronabi3 prophecy
cladakyxa'i2 target of the sword
cladakyxa'i3 sword wielder
kargau3 place made accessible
pacyzu'e2 sinful act
pacyzu'e3 standard by which the act is a sin
pifygau2 prisoner
ruxyxadle'a2 person possessed
ruxyzau2 person or action blessed
ruxse'i2 individual whose soul it is
gubysku2 announcement
gubysku3 audience of the announcement
nurgau2 person or thing protected
nurgau3 threat
""".strip().splitlines():
    key, gloss = line.split(" ", 1)
    word, place = key[:-1], int(key[-1])
    assert word in known and (word not in roots or (word, place) in expected), key
    assert key not in overrides, key
    overrides.add(key)
    glosses[word, place] = gloss

assert expected <= glosses.keys(), expected - glosses.keys()
result = {f"{prefixes[n]} {word}": gloss for (word, n), gloss in glosses.items()}
assert not result.keys() & read("combinations").keys()
(folder / "places.json").write_text(json.dumps(result, ensure_ascii=False, sort_keys=True, indent=2) + "\n")
print(f"{len(expected)} root places, {len(result) - len(expected)} additional places")
