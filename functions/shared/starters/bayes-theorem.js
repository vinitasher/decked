/* Starter path: Bayes' theorem. Format: see ../starter-library.js. */
export default {
  name: 'Bayes’ theorem',
  title: 'Bayes’ theorem',
  subject: 'Statistics',
  summary: 'Bayes’ theorem tells you how much to change your mind when you see new evidence. At the end you can calculate updated probabilities and avoid the mistakes that catch doctors, juries and journalists.',
  concepts: [
    {
      id: 'probability-as-a-share', title: 'Probability as a share of cases', stage: 'foundation', prerequisites: [],
      summary: 'Reading a probability as a count of cases, and what a base rate is.',
      objectives: ['Turn a probability into a count of cases', 'Identify the base rate in a situation'],
      intro: 'Every calculation in this path gets easier with one habit: imagine a crowd and count.',
      sections: [
        ['Count a crowd', 'A probability is a number from 0 to 1 that says how likely something is. A helpful way to read it is as a share of many similar cases: a probability of 0.02 means about 2 in every 100.\n\nTo turn a probability into a count, multiply it by the size of the group. The probability that something does not happen is 1 minus the probability that it does.', '3% of 1,000 light bulbs are faulty: 0.03 × 1,000 = 30 faulty bulbs. The other 970 work, which matches 1 − 0.03 = 0.97.'],
        ['The base rate', 'The base rate of something is how common it is in the group before you look at any evidence about one particular case. In Bayes’ theorem this starting probability is called the prior.\n\nThe base rate depends on the group. An illness can be rare among all adults and common among people who come to a clinic with certain symptoms, so always ask: a share of whom?', 'One in 500 people in a town has a certain allergy. Before you know anything else about a resident, the probability that they have it is 1 ÷ 500 = 0.002.']
      ],
      misconceptions: ['A probability of 0.3% is not 0.3. It is 0.003, or 3 in 1,000.', 'A base rate is not a fixed property of a disease or an event. It depends on the group you are looking at.'],
      recap: 'A probability can be read as a share of a crowd, so you can count cases instead of juggling decimals. The base rate is how common something is before you look at the evidence.',
      questions: [
        [0, '4% of 2,000 parcels arrive damaged. How many parcels is that?', '80', ['8', '400', '800'], '0.04 × 2,000 = 80. An answer of 800 treats 4% as 0.4.'],
        [0, 'The probability of rain tomorrow is 0.35. What is the probability of no rain?', '0.65', ['0.35', '1.35', '−0.35'], 'The two cases cover everything, so they add up to 1: 1 − 0.35 = 0.65.'],
        [0, 'Which statement matches a probability of 0.005?', 'About 5 in every 1,000 cases', ['About 5 in every 100 cases', 'About 1 in every 5 cases', 'About 50 in every 1,000 cases'], '0.005 × 1,000 = 5. Five in 100 would be 0.05.'],
        [1, 'In a city, 1 in 50 cars is electric. You are about to see a random car. What is the base rate of electric cars?', '2%', ['50%', '0.5%', '98%'], '1 ÷ 50 = 0.02, or 2%. The other 98% are not electric.'],
        [1, 'An email filter flags a message. Which number is the base rate of spam?', 'The share of all incoming messages that are spam', ['The share of flagged messages that are spam', 'The share of spam that the filter flags', 'The share of messages that are flagged'], 'The base rate ignores the evidence, which here is the flag. The other three all depend on the filter.'],
        [1, 'A disease affects 0.1% of adults, but 20% of patients referred to a specialist. Which base rate fits a person just referred to that specialist?', '20%', ['0.1%', '20.1%', '0.02%'], 'The base rate must match the group the person belongs to, which is now the referred patients.']
      ]
    },
    {
      id: 'conditional-probability-direction', title: 'Conditional probability', stage: 'foundation', prerequisites: ['probability-as-a-share'],
      summary: 'Probabilities within a smaller group, and why their direction matters.',
      objectives: ['Calculate a conditional probability from counts', 'Tell P(A given B) apart from P(B given A)'],
      intro: 'You can count cases in a crowd. Now count within only a part of it, because evidence always narrows the crowd.',
      sections: [
        ['Narrow the crowd', 'A conditional probability is the probability of one thing among only those cases where another thing is true. It is written P(A | B) and read as “the probability of A given B”.\n\nTo calculate it from counts, keep only the cases where B is true. Then ask what share of them also have A: the number with both, divided by the number with B.', 'Of 200 students, 50 play an instrument, and 20 of those 50 also sing. P(sings | plays) = 20 ÷ 50 = 0.4. The other 150 students do not matter for this question.'],
        ['Direction matters', 'P(A | B) and P(B | A) share the same overlap but divide it by different totals, so they can be very different numbers. Mixing them up is one of the most common errors in reasoning with evidence.\n\nTo keep them apart, say aloud which group you are looking inside: the words after “given”, or after “of the people who”.', 'Nearly all professional basketball players are tall, so P(tall | player) is close to 1. But very few tall people are professional players, so P(player | tall) is close to 0.']
      ],
      misconceptions: ['P(A | B) is not the same as P(B | A). They look inside different groups.', 'A conditional probability does not say that one thing causes the other. It only describes a share.'],
      recap: 'A conditional probability is a share within a narrowed crowd. Swapping the two sides changes the crowd, and usually the answer.',
      questions: [
        [0, 'Of 80 dogs in a shelter, 20 are puppies, and 5 of the puppies are brown. What is P(brown | puppy)?', '0.25', ['0.0625', '0.4', '4'], 'Look only at the 20 puppies: 5 ÷ 20 = 0.25. Dividing by all 80 dogs gives 0.0625, which answers another question.'],
        [0, 'A shop had 300 visitors. 60 used a coupon, and 45 of those bought something. What is the probability of buying, given a coupon?', '0.75', ['0.15', '0.2', '0.45'], '45 ÷ 60 = 0.75. Dividing 45 by all 300 visitors gives 0.15, which ignores the condition.'],
        [0, 'To find P(late | rain) from a year of train records, which records do you need as the total?', 'All rainy days', ['All late days', 'All days in the year', 'All days that were both rainy and late'], 'The condition sets the total. Days that were rainy and late are the part you divide by it.'],
        [1, '90% of a firm’s engineers studied mathematics. What does this say?', 'P(studied mathematics | engineer at the firm) = 0.9', ['P(engineer at the firm | studied mathematics) = 0.9', '90% of people who studied mathematics work at the firm', 'P(engineer at the firm) = 0.9'], 'The group looked inside is the firm’s engineers. Most people who studied mathematics work elsewhere.'],
        [1, 'Most fatal car journeys happen within 40 km of home. Why does this not show that short journeys are more dangerous per trip?', 'Most journeys of any kind happen near home', ['Long journeys are never fatal', 'The statistic must be false', 'Probabilities cannot describe accidents'], 'The figure is P(near home | fatal). The danger of a trip is P(fatal | near home), which also depends on how many safe trips happen there.'],
        [1, 'Which pair could both be true at once?', 'P(cough | flu) = 0.8 and P(flu | cough) = 0.05', ['P(cough | flu) = 0.8 and P(cough | flu) = 0.05', 'P(flu | cough) = 0.8 and P(no flu | cough) = 0.5', 'P(cough | flu) = 1.8 and P(flu | cough) = 0.05'], 'Many things cause coughs, so the two directions can differ widely. The others give one quantity two values, add up to more than 1, or exceed 1.']
      ]
    },
    {
      id: 'bayes-theorem-formula', title: 'The theorem itself', stage: 'core', prerequisites: ['conditional-probability-direction'],
      summary: 'Combining the base rate and the evidence into an updated probability.',
      objectives: ['Calculate an updated probability by counting', 'Name the parts of the formula and what each one does'],
      intro: 'You often know how likely the evidence is given the cause, but want the reverse. Bayes’ theorem turns one into the other.',
      sections: [
        ['Count both ways to get the evidence', 'Imagine 1,000 cases. First use the base rate to split them into those with the condition and those without. Then work out how many in each group would show the evidence.\n\nThe updated probability is the number with both the condition and the evidence, divided by everyone who shows the evidence. That total must include the false alarms.', '10% of 1,000 messages are spam: 100 spam, 900 not. A filter flags 90% of spam (90) and 5% of the rest (45). It flags 90 + 45 = 135 messages, and 90 ÷ 135 ≈ 0.67 of them are spam.'],
        ['The formula', 'The same calculation in symbols is P(H | E) = P(E | H) × P(H) ÷ P(E). H is the hypothesis, such as “this is spam”, and E is the evidence, such as “it was flagged”.\n\nP(H) is the prior, your probability before the evidence. P(E | H) is the likelihood, how well the hypothesis predicts the evidence. P(E) is how often the evidence appears at all, true and false alarms together. The result, P(H | E), is the posterior.', 'For the filter: 0.9 × 0.1 ÷ 0.135 ≈ 0.67. Here 0.135 is 0.9 × 0.1 + 0.05 × 0.9, the two ways to be flagged.']
      ],
      misconceptions: ['A filter that catches 90% of spam does not make 90% of its flags right. False alarms count in the total.', 'P(E) is not only the true alarms. It includes every way in which the evidence can appear.'],
      recap: 'The updated probability is the true alarms divided by all alarms. In symbols, the posterior is the likelihood times the prior, divided by the overall probability of the evidence.',
      questions: [
        [0, '1,000 people: 1% have a condition. A test finds all 10 of them and also wrongly flags 90 of the others. Someone is flagged. What is the probability that they have the condition?', '10%', ['1%', '90%', '100%'], 'There are 10 true alarms among 10 + 90 = 100 alarms, so 10%. The test finding everyone with the condition does not remove the false alarms.'],
        [0, '20% of 500 apples are bruised. A scanner flags 80% of the bruised ones and 10% of the good ones. What share of flagged apples is bruised?', 'About 67%', ['80%', '20%', 'About 89%'], '100 are bruised, of which 80 are flagged. 400 are good, of which 40 are flagged. 80 ÷ 120 ≈ 0.67.'],
        [0, 'In a count of 1,000 cases, which number do you divide by to get P(condition | evidence)?', 'Everyone who shows the evidence', ['All 1,000 cases', 'Everyone who has the condition', 'Everyone wrongly flagged'], 'The evidence is what you know, so it sets the crowd. That crowd holds both true and false alarms.'],
        [1, 'In P(H | E) = P(E | H) × P(H) ÷ P(E), what is P(H)?', 'The probability of the hypothesis before the evidence', ['The probability of the hypothesis after the evidence', 'The probability of the evidence if the hypothesis is true', 'The probability of the evidence overall'], 'P(H) is the prior. The updated value is P(H | E), the posterior.'],
        [1, 'The prior is 0.2, the likelihood is 0.6 and P(E) is 0.3. What is the posterior?', '0.4', ['0.12', '0.036', '0.9'], '0.6 × 0.2 ÷ 0.3 = 0.4. Stopping at 0.12 leaves out the division by P(E).'],
        [1, 'The evidence turns out to be just as likely when the hypothesis is false as when it is true. What does the theorem say?', 'The probability stays at the prior', ['The probability rises to 1', 'The probability falls to 0', 'The probability becomes 50% whatever the prior was'], 'Then P(E | H) equals P(E), and they cancel, which leaves the prior. Such evidence tells you nothing.']
      ]
    },
    {
      id: 'bayes-theorem-in-practice', title: 'Using Bayes’ theorem', stage: 'target', prerequisites: ['bayes-theorem-formula'],
      summary: 'Avoiding base rate neglect, and updating again as more evidence arrives.',
      objectives: ['Explain why a good test can still give mostly false alarms', 'Update a probability again with a second piece of evidence'],
      intro: 'The formula is the easy part. This step is about seeing where it applies, and why intuition so often fails.',
      sections: [
        ['Base rate neglect', 'When something is rare, even a small false alarm rate applied to a huge number of unaffected cases gives many false alarms. They can easily outnumber the true ones. Ignoring this is called base rate neglect.\n\nThis does not make the test useless. A positive result can raise the probability many times over and still leave it below one half.', '0.5% of 10,000 people have a disease: 50 people. A test finds 48 of them and wrongly flags 5% of the other 9,950, which is about 498. Only 48 of about 546 positives, roughly 9%, have the disease. Before the test it was 0.5%.'],
        ['Update again', 'After one piece of evidence, the posterior becomes the prior for the next. Repeat the same calculation with the new starting point.\n\nThis works directly when the pieces of evidence are independent given the truth, which means that one false alarm does not make another more likely. If two tests fail for the same reason, the second adds less than the calculation claims.', 'After a first positive test a patient stands at 10%. An independent second test flags 90% of the ill and 10% of the healthy. Of 1,000 such patients, 90 ill and 90 healthy are flagged, so a second positive gives 90 ÷ 180 = 50%.']
      ],
      misconceptions: ['“The test is 95% accurate” does not mean that a positive result is 95% likely to be right. That depends on the base rate.', 'Repeating the same test does not always add strong evidence. If the errors have a shared cause, the results are not independent.'],
      recap: 'Rare conditions produce many false alarms, so start from the base rate. Each posterior becomes the next prior, as long as the new evidence is independent.',
      questions: [
        [0, 'An airport scan for a very rare threat has a 1% false alarm rate. Why are nearly all its alarms false?', 'Almost every passenger is harmless, so 1% of them far outnumbers the real threats', ['A 1% false alarm rate means that 99% of alarms are false', 'The scan cannot detect real threats', 'Rare threats set off the alarm less loudly'], 'The false alarms come from an enormous harmless group. The false alarm rate on its own does not give the share of alarms that are false.'],
        [0, 'The same test is used in two towns. The disease is ten times more common in town A. Where is a positive result more likely to be right?', 'In town A', ['In town B', 'Equally in both, because the test is the same', 'It cannot depend on the town'], 'A higher base rate gives more true alarms for about the same number of false ones.'],
        [0, 'A positive result moves a patient from 0.5% to 9%. Which reading is right?', 'The result is strong evidence, but the disease is still unlikely', ['The test is useless, because 9% is below 50%', 'The patient has the disease', 'The patient is 91% likely to have the disease'], 'The probability rose eighteen-fold, which is a lot. It started so low that it is still small.'],
        [1, 'After one piece of evidence your probability is 0.3. New, independent evidence arrives. What do you use as the prior?', '0.3', ['The original base rate', '0.5', '0.7'], 'The posterior from the first step already contains the base rate. Starting again from it would throw away the first evidence.'],
        [1, 'The prior is 50%. The evidence appears in 80% of cases where the claim is true and 20% where it is false. What is the posterior?', '80%', ['50%', '40%', '100%'], 'Of 100 cases, 50 are true with 40 showing the evidence, and 50 are false with 10 showing it. 40 ÷ 50 = 80%.'],
        [1, 'Two witnesses tell the same story, but the second only heard it from the first. How should the second change your probability?', 'Much less than an independent witness would', ['As much as an independent witness would', 'Twice as much, because the stories match', 'It should reduce it to zero'], 'If the first is wrong, the second is wrong for the same reason, so the evidence is not independent.']
      ]
    }
  ]
};
