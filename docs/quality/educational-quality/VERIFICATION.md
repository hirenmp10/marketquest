# Educational quality verification

The production maintenance release and this educational review have separate
release decisions. This branch adds curriculum, placement, Coach, evidence
and daily-practice changes. It keeps the five-section navigation.

## Comparison

The two browser runs used the same 21 synthetic persona definitions, study
goals, viewport sizes, starting cash and scripted history. Both servers used
8 December 2026 as the simulated learning date. Fresh assignment variants can
differ. The placement designs intentionally ask different questions, so a
higher or lower placement score cannot measure a learning gain.

The topic recommendations are assessed by whether the initial lesson belongs
to the requested subject. Starting personal finance at Needs and wants,
saving at Saving habits, investing at Saving versus investing, and business at
Customer problems and research count as alignment. This is a subject-matching
check. It does not score lesson usefulness.

| Check | V1.2.0 baseline | Education review |
| --- | --- | --- |
| Starting lesson aligned with the selected subject | 6 of 21 browser journeys | 21 of 21 |
| Worked example offered before answering the first lesson | 0 of 21 browser journeys | 21 of 21 |
| Same user session, wallet and completed progress after reopening | 21 of 21 browser journeys | 21 of 21 |
| Objective matrix, 61 topics at four levels across 182 variants | 60 topics reused Foundation prompts in Practice | 0 topics reused the same Foundation and Practice prompts in all paired variants |
| Mastery cases | 60 topics joined two basic checks | 0 topics used the joined-basic format |
| Expert case variety | 49 topics had a single prompt in the sample | 0 topics had a single prompt. Each has at least two case structures |
| 45 independent financial vectors | 44 matched | 45 matched |
| Six weeks of five-minute allowance plans | 41 distinct practical prompts and one distinct topical check | 42 distinct practical prompts and 23 distinct topical checks in the controlled replay |
| Early Expert from same-day first-option guessing | 12 of 12 scripted profiles reached Expert | 0 of 12 reached Expert that day |
| Correction after a missed daily problem | Fresh Expert success cleared the active miss, but the next plan still used the old mistake | A fresh Expert correction cleared the obsolete guidance |
| Coach audit corpus | 25 of 60 answers began with the measured refusal, clarification, or input-request phrases | 11 of 60. The set includes appropriate requests for clarification and safe refusals |
| Annual-interest context | A change such as “What about five years?” lost the earlier inputs | ₹10,000 at 10% annual compounding carried forward and updated to ₹16,105.10. A worked table shows the annual balances |

The Academy adds a dedicated Practice case, a new Mastery decision and an
alternate Expert case for 60 objectives. Compound interest retains its
separate calculation and decision families. The review ran answer,
uniqueness, finance and rendering checks. Independent educator review and
human transfer testing remain open.

The five-minute core groups the concept, revision and short answers. Market
exploration and longer challenges are separately labeled. The guided check
varies among ready topics when the scheduled prompt appeared in the last
three plans. Existing saved sessions retain their original questions.

## Placement and evidence

Learners can opt into up to three topics. The check starts with application
and moves through reasoning and two Expert cases if they continue answering
correctly. It gives a topic-level starting suggestion and shows how many cases
were checked. A learner can select any difficulty independently of placement,
age, XP, or an earned mastery tier.

Placement awards zero XP or mastery. Repeated submissions use the same
recorded answer position. The review exercises mixed skill levels, including
Expert in investing risk and Foundation in payments on the same profile.
Memorized items can still influence a suggestion. The advice remains
provisional.

Academy separates topics explored, completed lessons, guided answers,
independent application, recorded mastery, and delayed retention. An early
mistake can shorten the review date without shortening the fixed Expert
qualification window. Existing achievements remain credited. Controlled
tests replayed answers and guesses across eight days and used a fresh
independent check at the fixed date.

The matched journeys covered first-time and returning learners, synthetic
younger learners, mixed subject knowledge, a five-minute routine, fast
guessing, memorized questions, and keyboard navigation. They included lesson
feedback, a calculator exercise and a simulated trade. The longer replay
used prepared daily plans and simulated time. These checks measure app
behavior. A student's ability to explain or transfer a concept still needs
direct assessment.

[Privacy-respecting learner evaluation](HUMAN_EVALUATION.md)
