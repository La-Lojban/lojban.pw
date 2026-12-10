---
title: Comparing Japanese and Lojban meanings
meta.description: An exploratory semantic search for Japanese predicate meanings and constructions that deserve closer comparison with Lojban.
---

<iframe class="semantic-comparison-frame" data-auto-height="true" scrolling="no" title="Japanese–Lojban semantic comparison" src="/assets/research/japanese-lojban-semantics/index.html" loading="lazy" style="height:80vh;border:1px solid #c9c9c9" ></iframe>

[Open the comparison on its own](/assets/research/japanese-lojban-semantics/index.html). The viewer contains the complete ranking, displays 50 rows at a time, and uses a background worker where the browser supports it.

## What the numbers mean

Languages do not divide meaning into words in the same way. Comparing Japanese with Lojban can reveal distinctions worth examining: a Japanese word may group several meanings together, while Lojban may express one of them with a different predicate, a compound, or a grammatical construction.

The search above is a **starting point for investigation**, not a list of meanings that Lojban cannot express. A missing dictionary match may reflect different wording, an unlisted compound, or a meaning expressed by a phrase rather than one word.

Search above by Japanese word, English gloss, or Lojban word. Sort the candidates by semantic distance in either direction or by the frequency of the Japanese lemma. The nearest gismu is shown separately from the closest result in the combined dictionary.


We matched verb lemmas from the [Kyoto University Web Document Leads Corpus (KWDLC)](https://github.com/ku-nlp/KWDLC) with senses from [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project). The search compares each Japanese sense's **English gloss** against English definitions and glosswords from local Lojban gismu, lujvo and fu'ivla dictionaries. It uses the English [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) sentence embedding model. Distance is one minus the cosine similarity to the nearest dictionary entry: a larger value indicates a weaker model match.

The snapshot contains **1,786** distinct corpus verb lemmas. Of these, **1,673** matched at least one JMdict verb sense; **113** did not. The viewer ranks **6,815** candidate senses against **13,005** Lojban dictionary records. Lemma frequency does not establish which sense was used in a particular corpus sentence. The ranking does not test place structure, scope, presupposition, pragmatics, or what Lojban can express compositionally.

There are obvious false matches. For example, the model's closest result for 食べる, “to eat,” is **vacycti**, which adds eating for dinner; its nearest gismu result is **xagji**, “is hungry,” rather than **citka**, “eats.” A low distance therefore does not prove equivalence, and a high distance does not prove a gap.

## Constructions to investigate

Words are only part of the comparison. The [Japanese semantic test suite JSeM](https://github.com/DaisukeBekki/JSeM) provides inference examples that suggest further questions:

- **Beginning and completion.** In CV1, someone begins walking; in CV4, the eastern sky begins to brighten. The suite treats the inference to the completed change of state as uncertain. Compare this with Lojban **co'a** and **co'u** and the event distinctions in [UnCLL §10.10: Event contours](https://la-lojban.github.io/uncll/romoi/xhtml_section_chunks/section-event-contours.html).
- **Exclusive focus and negation.** In Tor1, “Only Taro submitted a report” does not entail “Taro did not submit a report.” Compare focus attachment and negation with **po'o** in [UnCLL §13.12: Discursives](https://la-lojban.github.io/uncll/romoi/xhtml_section_chunks/section-discursives.html).
- **Location and predicate class.** CP1 gives a hiding-in-a-closet example with Japanese **de** and **ni**. It is a useful control for comparing locative relationships; it does not imply that the particles are interchangeable in general.

These examples are research leads, not confirmed gaps or tested implementation defects. They are not included in the lexical distance ranking: comparing constructions requires their argument structure, scope and context.

## Sources and limitations

The Japanese FrameNet lexicon and Constructicon were not available for this analysis, so this is not a complete inventory of Japanese constructions. The [JSeM source](https://github.com/DaisukeBekki/JSeM) records the original examples and inference labels.

The Japanese–English dictionary entries and glosses are derived from the JMdict/EDICT dictionary files, copyright the Electronic Dictionary Research and Development Group, and are used under the [EDRDG licence](https://www.edrdg.org/edrdg/licence.html) and [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The comparison is a dated research snapshot retrieved on 10 December 2026; dictionary data and source annotations may have changed since then. The model supplies search suggestions, not expert bilingual judgments.
