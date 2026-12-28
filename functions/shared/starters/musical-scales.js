/* Starter path: musical scales. Format: see ../starter-library.js. */
export default {
  name: 'Musical scales',
  title: 'Musical scales',
  subject: 'Music theory',
  summary: 'A scale is a set of notes chosen from the twelve in an octave, in a fixed pattern of steps. At the end you can build major and minor scales from any note and explain how they are related. The path covers the scales of Western music.',
  concepts: [
    {
      id: 'octaves-and-semitones', title: 'Octaves and semitones', stage: 'foundation', prerequisites: [],
      summary: 'The twelve notes, and how distances between them are measured.',
      objectives: ['Explain what an octave is', 'Count the semitones between two notes'],
      intro: 'Before you can choose notes for a scale, you need to know which notes there are and how to measure the distance between them.',
      sections: [
        ['The octave', 'A musical note is a vibration, and its pitch depends on how fast it vibrates, measured in hertz (Hz). When one note vibrates exactly twice as fast as another, the two sound so alike that they get the same letter name. The distance between them is an octave.\n\nThat is why note names repeat along a piano. Each step of an octave doubles the frequency; it does not add a fixed amount.', 'Orchestras tune to an A of about 440 Hz. The A one octave higher is 880 Hz, and the A one octave lower is 220 Hz.'],
        ['Twelve semitones', 'Western music divides the octave into twelve equal steps called semitones. On a piano, a semitone is the distance from any key to the very next one, black or white. Two semitones make a whole tone.\n\nFrom C the twelve notes are C, C♯, D, D♯, E, F, F♯, G, G♯, A, A♯, B, and then C again. A sharp (♯) raises a note by one semitone, and a flat (♭) lowers it by one. There is no black key between E and F or between B and C, so those pairs are only one semitone apart.', 'From C to E: C♯, D, D♯, E. That is four semitones, or two whole tones. From E to G: F, F♯, G. That is three.']
      ],
      misconceptions: ['Neighboring white keys are not always a whole tone apart. E to F and B to C are semitones.', 'An octave higher does not mean adding a fixed number of hertz. It means doubling the frequency.'],
      recap: 'An octave is a doubling of frequency and spans twelve semitones. Count semitones by moving to the very next key, and remember that E to F and B to C have no key between them.',
      questions: [
        [0, 'A note vibrates at 300 Hz. What is the frequency one octave higher?', '600 Hz', ['312 Hz', '450 Hz', '3,600 Hz'], 'An octave up doubles the frequency. Adding 12 confuses the twelve semitones with hertz.'],
        [0, 'Why do two notes an octave apart share a letter name?', 'One vibrates twice as fast as the other, and they sound very alike', ['They have the same frequency', 'They are next to each other on the piano', 'They are always played together'], 'The 2 to 1 ratio makes them blend so closely that they are treated as the same note, higher or lower.'],
        [0, 'What is the frequency two octaves above 110 Hz?', '440 Hz', ['220 Hz', '330 Hz', '112 Hz'], 'Double twice: 110 to 220, then 220 to 440. Tripling to 330 Hz is not a whole number of octaves.'],
        [1, 'How many semitones is it from D up to F?', '3', ['2', '4', '5'], 'D♯, E, F: three steps. Counting two assumes that every letter is a whole tone apart and skips a step.'],
        [1, 'Which pair of notes is exactly one semitone apart?', 'B and C', ['C and D', 'F and G', 'A and B'], 'No key lies between B and C. The other pairs have a black key between them, so they are whole tones.'],
        [1, 'Which note is seven semitones above C?', 'G', ['F', 'F♯', 'A'], 'C♯, D, D♯, E, F, F♯, G is seven steps. F♯ is only six.'],
        [0, 'Which frequency belongs to a note one octave below 500 Hz?', '250 Hz', ['488 Hz', '400 Hz', '1,000 Hz'], 'One octave down halves the frequency. 1,000 Hz is an octave up.'],
        [0, 'One note vibrates at 200 Hz and another at 800 Hz. How far apart are they?', 'Two octaves', ['Four octaves', 'One octave', 'Six hundred semitones'], '200 doubles to 400 and again to 800. Four times the frequency is two doublings.'],
        [0, 'A singer sings the same tune one octave higher than another. Why do they still seem to sing the same notes?', 'Each note has twice the frequency and keeps its letter name', ['Each note has the same frequency', 'Each note is twelve hertz higher', 'They sing at the same loudness'], 'Notes an octave apart sound alike because of the 2 to 1 ratio. The added number of hertz differs from note to note.'],
        [1, 'How many semitones are there from A up to the next C?', '3', ['2', '4', '5'], 'A♯, B, C: three steps. There is no key between B and C.'],
        [1, 'Start on F and go up four semitones. Where do you land?', 'A', ['G♯', 'A♯', 'B'], 'F♯, G, G♯, A: four steps. A♯ is one step too far.'],
        [1, 'Which distance is the largest?', 'D to A', ['C to F', 'E to A', 'B to E'], 'D to A is seven semitones. The other three are five each.']
      ]
    },
    {
      id: 'major-scale-pattern', title: 'The major scale', stage: 'core', prerequisites: ['octaves-and-semitones'],
      summary: 'The step pattern behind the major scale, starting from any note.',
      objectives: ['State the step pattern of a major scale', 'Build a major scale from any starting note'],
      intro: 'You can measure distances in semitones. A scale is simply a recipe of such distances.',
      sections: [
        ['A pattern of steps', 'A major scale has seven different notes and then reaches the first one again an octave higher. What makes it major is not which notes it has but the pattern of steps between them: whole, whole, half, whole, whole, whole, half. A half step is one semitone and a whole step is two.\n\nThe steps add up to 2 + 2 + 1 + 2 + 2 + 2 + 1 = 12 semitones, exactly one octave. The first note, which gives the scale its name, is called the tonic.', 'Play the white keys from C to C. The half steps fall between E and F and between B and C, just where the pattern wants them. That is why C major needs no black keys.'],
        ['Start anywhere', 'To build a major scale from another note, follow the same pattern from there. You will need sharps or flats to keep the steps right.\n\nUse each letter name once. That is how you decide between two names for the same key, such as F♯ and G♭: pick the one that gives a letter you have not used yet.', 'G major: G, A, B, C, D, E, F♯, G. From E a whole step leads to F♯, not to F. From D the pattern gives D, E, F♯, G, A, B, C♯, D.']
      ],
      misconceptions: ['A major scale is not simply the white keys. That is true only when you start on C.', 'Sharps in a scale are not decoration. They keep the pattern of steps the same.'],
      recap: 'Every major scale follows whole, whole, half, whole, whole, whole, half. Start on any note, follow the pattern, and use each letter once.',
      questions: [
        [0, 'What is the step pattern of a major scale?', 'Whole, whole, half, whole, whole, whole, half', ['Whole, half, whole, whole, half, whole, whole', 'Whole, whole, whole, half, whole, whole, half', 'Half, whole, whole, whole, half, whole, whole'], 'The half steps come after the third and seventh notes. The pattern that starts whole, half is the natural minor.'],
        [0, 'Between which notes of a major scale do the half steps lie?', 'The 3rd and 4th, and the 7th and 8th', ['The 2nd and 3rd, and the 5th and 6th', 'The 1st and 2nd, and the 4th and 5th', 'The 4th and 5th, and the 7th and 8th'], 'In C major these are E to F and B to C.'],
        [0, 'How many semitones does the major pattern cover from the first note to its octave?', '12', ['7', '8', '14'], 'Five whole steps and two half steps: 5 × 2 + 2 × 1 = 12. Seven is the number of different notes.'],
        [1, 'Which note does G major need that C major does not?', 'F♯', ['B♭', 'C♯', 'G♯'], 'The seventh note must lie a half step below G, and that is F♯.'],
        [1, 'You build F major: F, G, A, and then what?', 'B♭', ['B', 'A♯, written as such', 'C'], 'The third step is a half step, so the note is one semitone above A. It is called B♭ because the letter A is already used.'],
        [1, 'Which is the D major scale?', 'D, E, F♯, G, A, B, C♯, D', ['D, E, F, G, A, B, C, D', 'D, E, F, G, A, B♭, C, D', 'D, E, F♯, G, A, B, C, D'], 'Following the pattern from D raises both F and C. Leaving C natural puts a whole step at the end instead of a half step.'],
        [0, 'How many different notes does a major scale have before the first one returns?', '7', ['8', '12', '5'], 'The eighth note is the first one again, an octave higher. Twelve is the number of semitones in an octave.'],
        [0, 'A scale starts whole, whole, whole, half. Why is it not a major scale?', 'The first half step should come after two whole steps', ['A major scale has no half steps', 'A major scale starts with a half step', 'A major scale must start on C'], 'The major pattern begins whole, whole, half. Here the half step comes one step too late.'],
        [0, 'How many half steps does the major pattern contain?', '2', ['1', '5', '7'], 'There are two half steps and five whole steps.'],
        [1, 'What is the third note of A major?', 'C♯', ['C', 'D', 'B♯'], 'A whole step leads to B, and another whole step to C♯. C is only a half step above B.'],
        [1, 'B♭ major starts B♭, C, D. What is the fourth note?', 'E♭', ['E', 'F', 'D♯, written as such'], 'The third step is a half step, so it is one semitone above D. It is written E♭ because the letter D is already used.'],
        [1, 'What is the seventh note of E major?', 'D♯', ['D', 'E♭, written as such', 'C♯'], 'The seventh note lies a half step below the tonic. It is written D♯, because the letter E belongs to the tonic.']
      ]
    },
    {
      id: 'natural-and-harmonic-minor', title: 'Minor scales', stage: 'core', prerequisites: ['major-scale-pattern'],
      summary: 'How minor scales differ from major ones, and how they are related.',
      objectives: ['Build a natural minor scale', 'Explain how relative major and minor scales are linked'],
      intro: 'Change the pattern of steps and the character changes. The minor scale is the most common example.',
      sections: [
        ['The minor pattern', 'The natural minor scale follows the pattern whole, half, whole, whole, half, whole, whole. Compared with the major scale from the same note, its 3rd, 6th and 7th notes are each a semitone lower.\n\nThe lowered third matters most to the sound. Many Western listeners hear major as bright and minor as darker, although tempo, rhythm and culture matter as well. A common variant, the harmonic minor, raises the 7th note again so that it pulls more strongly to the tonic.', 'C major: C, D, E, F, G, A, B. C natural minor: C, D, E♭, F, G, A♭, B♭. C harmonic minor keeps E♭ and A♭ but uses B.'],
        ['Relatives', 'Each major scale shares all its notes with one natural minor scale, called its relative minor. It starts on the 6th note of the major scale, which is three semitones below the tonic.\n\nThe notes are the same, but the home note differs. Music in A minor comes to rest on A, and music in C major comes to rest on C.', 'C major is C, D, E, F, G, A, B. Start from its 6th note and you get A, B, C, D, E, F, G: A natural minor.']
      ],
      misconceptions: ['Relative scales are not the same scale. They share notes but have different home notes.', 'C minor is not the relative minor of C major. It shares the tonic but not the notes, and is called the parallel minor.'],
      recap: 'The natural minor lowers the 3rd, 6th and 7th notes of the major scale from the same tonic. Each major scale also shares its notes with a relative minor, three semitones below.',
      questions: [
        [0, 'Which notes of a major scale are lowered to get the natural minor from the same tonic?', 'The 3rd, 6th and 7th', ['Only the 3rd', 'The 2nd, 3rd and 6th', 'The 4th, 5th and 7th'], 'All three go down a semitone. Lowering the 3rd alone leaves a different scale.'],
        [0, 'Which is the C natural minor scale?', 'C, D, E♭, F, G, A♭, B♭', ['C, D, E♭, F, G, A, B', 'C, D, E, F, G, A♭, B♭', 'C, D♭, E♭, F, G♭, A♭, B♭'], 'The 3rd, 6th and 7th of C major are lowered. With A and B left as they are, it is not the natural minor.'],
        [0, 'How does the harmonic minor differ from the natural minor?', 'Its 7th note is a semitone higher', ['Its 3rd note is a semitone higher', 'It has eight different notes', 'Its 6th note is a semitone lower'], 'The raised 7th lies a half step below the tonic and pulls toward it. Raising the 3rd would remove the minor sound.'],
        [1, 'What is the relative minor of C major?', 'A minor', ['C minor', 'E minor', 'F minor'], 'A is the 6th note of C major, and both scales use only white keys. C minor shares the tonic but not the notes.'],
        [1, 'G major and E natural minor contain the same notes. What makes a melody sound like E minor?', 'It treats E as home and comes to rest there', ['It leaves out the F♯', 'It must be played more slowly', 'It must start on G'], 'The home note decides. Both scales contain F♯.'],
        [1, 'D major has the notes D, E, F♯, G, A, B, C♯. What is its relative minor?', 'B minor', ['D minor', 'A minor', 'F♯ minor'], 'The 6th note of D major is B, three semitones below D.'],
        [0, 'What is the step pattern of the natural minor scale?', 'Whole, half, whole, whole, half, whole, whole', ['Whole, whole, half, whole, whole, whole, half', 'Half, whole, whole, half, whole, whole, whole', 'Whole, half, whole, whole, whole, whole, half'], 'The half steps come after the second and fifth notes. The pattern that starts whole, whole, half is the major scale.'],
        [0, 'What is the third note of G natural minor?', 'B♭', ['B', 'A', 'C'], 'A whole step from G leads to A, and a half step to B♭. B is the third note of G major.'],
        [0, 'A harmonic minor contains A, B, C, D, E, F and one more note. Which?', 'G♯', ['G', 'F♯', 'A♯'], 'The harmonic minor raises the 7th note, so G becomes G♯. With G it is the natural minor.'],
        [1, 'What is the relative minor of F major, with the notes F, G, A, B♭, C, D, E?', 'D minor', ['F minor', 'A minor', 'C minor'], 'The 6th note of F major is D, three semitones below F.'],
        [1, 'E minor is the relative minor of which major scale?', 'G major', ['E major', 'C major', 'D major'], 'The relative major lies three semitones above: F, F♯, G. E major shares the tonic but not the notes.'],
        [1, 'How does C minor differ from A minor in its relation to C major?', 'C minor shares its tonic, and A minor shares its notes', ['C minor shares its notes, and A minor shares its tonic', 'Both share its notes', 'Neither has anything in common with it'], 'C minor is the parallel minor, and A minor is the relative minor.']
      ]
    },
    {
      id: 'scales-and-keys', title: 'Scales, keys and other patterns', stage: 'target', prerequisites: ['natural-and-harmonic-minor'],
      summary: 'What it means to be in a key, and how one idea explains many scales.',
      objectives: ['Explain what it means for music to be in a key', 'Transpose a melody by keeping its pattern of steps'],
      intro: 'You can build scales. This last step shows what musicians do with them.',
      sections: [
        ['Being in a key', 'A piece in G major mostly uses the notes of the G major scale and treats G as home: tension leads away from it and settles when it returns. Notes from outside the scale can appear for color without changing the key.\n\nOther patterns work in the same way. The major pentatonic scale keeps five notes of the major scale, the 1st, 2nd, 3rd, 5th and 6th. Leaving out the 4th and 7th removes both half steps, so no two neighbors clash.', 'C major pentatonic is C, D, E, G, A. Folk tunes from many parts of the world use five-note scales like this.'],
        ['Same tune, other notes', 'We recognize a melody by the distances between its notes, not by the notes themselves. Moving every note by the same number of semitones is called transposing. The tune stays the same, only higher or lower.\n\nThis is also why the major pattern sounds major from any starting note. Singers use it to put a song within their range.', 'A tune starts C, D, E, C. Two semitones higher it is D, E, F♯, D. Playing D, E, F, D instead changes the second step from whole to half, and the tune sounds different.']
      ],
      misconceptions: ['Being in a key does not forbid other notes. It means that one note feels like home.', 'Transposing is not moving every note to the next letter. Every note must move by the same number of semitones.'],
      recap: 'A key is a home note together with the scale around it. Because patterns of steps carry the sound, a scale or tune can start anywhere if every distance is kept.',
      questions: [
        [0, 'A song uses mostly the notes of G major, comes to rest on G, and has one C♯. What key is it most likely in?', 'G major', ['C♯ major', 'No key, because C♯ is outside the scale', 'C major'], 'The home note and most of the notes point to G major. A single outside note adds color and does not change the key.'],
        [0, 'Which notes of C major are left out of C major pentatonic?', 'F and B', ['D and A', 'E and G', 'C and F'], 'The 4th and 7th are left out, and with them both half steps.'],
        [0, 'What tells you most about the key of a piece?', 'Which note feels like home', ['How fast it is played', 'Which note is played loudest', 'How many instruments play'], 'A key is centered on a tonic. Two keys can share all their notes and differ only in that center.'],
        [1, 'The melody E, F, G is moved up two semitones. What are the new notes?', 'F♯, G, A', ['F, G, A', 'G, A, B', 'F♯, G♯, A'], 'Each note goes up two semitones: E to F♯, F to G, G to A. F, G, A moves each note to the next letter and changes the distances.'],
        [1, 'Why does a transposed melody still sound like the same tune?', 'The distances between its notes are unchanged', ['The frequencies of its notes are unchanged', 'It uses the same letter names', 'It stays in the same key'], 'All pitches change, and usually the key and letter names do too. Only the pattern of distances is kept.'],
        [1, 'A song in C major is too low for a singer, who wants it three semitones higher. What is the new key?', 'E♭ major', ['D major', 'E major', 'F major'], 'Three semitones above C: C♯, D, E♭. D is two above C, and E is four.'],
        [0, 'Two songs use exactly the same seven notes, but one rests on C and the other on A. What can you say?', 'They are most likely in different keys, C major and A minor', ['They are in the same key, because the notes are the same', 'Neither has a key', 'Both are in C major, because C comes first in the alphabet of the scale'], 'The home note separates relative keys. The set of notes alone does not decide.'],
        [0, 'Which five notes make up G major pentatonic?', 'G, A, B, D, E', ['G, B, C, D, F♯', 'G, A, C, D, E', 'G, A, B, C, D'], 'Keep the 1st, 2nd, 3rd, 5th and 6th notes of G major. C and F♯, the 4th and 7th, are left out.'],
        [0, 'Why does the major pentatonic scale have no two neighboring notes a semitone apart?', 'It leaves out the 4th and 7th notes, where both half steps lie', ['It has only whole steps between its notes', 'It uses only black keys', 'It has more notes than the major scale'], 'Without those two notes the half steps are gone. The gaps that remain are whole steps and steps of three semitones.'],
        [1, 'A tune starts G, A, B, G. You move it up five semitones. What are the new notes?', 'C, D, E, C', ['B, C, D, B', 'C, D, E♭, C', 'D, E, F♯, D'], 'Five semitones above G is C, above A is D, and above B is E.'],
        [1, 'A tune starts C, E, G. A friend plays it as D, F, A and calls it transposed. Why does it sound different?', 'C to E is four semitones, but D to F is only three', ['Every note moved by the same number of semitones', 'Transposed tunes always sound different', 'D, F, A is one octave higher'], 'Moving each note to the next letter changes the distances. Two semitones higher it would be D, F♯, A.'],
        [1, 'A song in A major is two semitones too high for a singer. Which key should the band use?', 'G major', ['B major', 'F♯ major', 'A♭ major'], 'Two semitones below A is G. B is two semitones above, which makes it worse.']
      ]
    }
  ]
};
