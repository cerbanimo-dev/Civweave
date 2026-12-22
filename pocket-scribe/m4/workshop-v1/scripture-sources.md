# Offline verse and word data

The English King James Version and word alignments come from CrossWire Bible Society via [Metaxia](https://github.com/metaxiamultimedia/scriptures-js-source-crosswire-kjv/tree/2aaeb2eca794921052658158acff727824a9e6df/data/crosswire-KJV). Their metadata grants general public distribution. See the project's notice regarding Crown rights in the UK. The compact index keeps verse references, word order and Strong’s numbers including shared and multiple codes. It omits editorial notes and normalizes spacing.

Greek and Hebrew dictionaries by James Strong (1890, 1894), JSON by Open Scriptures (2009, 2010) under CC BY-SA. The extracted dictionary fields in the pack retain CC BY-SA. [Source and credits](https://github.com/openscriptures/strongs/tree/0acd2f251c2d35ff8db2dece4e0593979d3ac223) include Ulrik Petersen, David Instone-Brewer and David Troidl.

Run python build-scripture.py to regenerate the data. The normal app build uses the checked-in compressed pack. No sermon content is sent to these sources.
