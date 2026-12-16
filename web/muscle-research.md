# Which muscles each exercise colours, and why

Checked 12 December 2026. `muscles.js` holds the lists. The legend, the tap model and every rendered clip read them from there, and `tools/check_colours.py` checks each clip's pixels against them.

## The rule

- **Main (red)** is the ExRx target. Add any ExRx synergist that EMG in one study shows working at least as hard as the target.
- **Helping (amber)** is the other ExRx synergists, plus any stabiliser that EMG shows at about 20% of its maximum (%MVIC) or more. Stabilisers without that evidence stay plain.
- **With no ExRx page for the exercise**, EMG for the exercise itself decides: the muscles working hardest are main, and the rest at 20% or more are helping.
- **With no ExRx page and no EMG**, the list is an anatomical inference and is marked "inferred" below.

ExRx refuses automated reads, so its pages were read as Wayback Machine copies from 2022 to early 2025, `https://web.archive.org/web/2024/https://exrx.net/WeightExercises/<page>`.

## Sources read

Every number below was read in the source itself during this check (full text, table or abstract, as stated). A claim from an earlier draft that could not be found is listed under "Dropped".

| Source | Exercise and condition | What it gives (%MVIC unless stated) | Read at |
|---|---|---|---|
| Kang et al. 2014, n=15 | Standard push-up (condition 1) | Clavicular pec 79.1, sternal pec 64.5, serratus 45.5, rectus abdominis 21.8 | pmc.ncbi.nlm.nih.gov/articles/PMC4085219 |
| Lin et al. 2026, Table 2 | Stable push-up at 0° | Pec major 40.8, front deltoid 49.1, triceps 34.5, serratus 34.2, upper trapezius 10.1 | europepmc.org PMC13005487 full text |
| Lin et al. 2026, Table 2 | Stable incline push-up at +30° | Pec major 40.6, front deltoid 41.1, triceps 29.5, serratus 22.5, upper trapezius 5.0 | same |
| Fukunaga et al. 2022, Table 1, n=10 | Band pull-apart, horizontal, palm up | Middle trapezius 56.0, lower trapezius 52.4, upper trapezius 44.7, infraspinatus 42.5, rear deltoid 33.2 | PMC8975561 full text |
| Youdas et al. 2016, n=26 (abstract, grouped bands) | Inverted row, four grips | Over 61: biceps, lats, lower trapezius, rear deltoid. 41 to 60: upper and middle trapezius, lumbar multifidus. 21 to 40: longissimus, rectus abdominis | PubMed 26422610 |
| Youdas et al. 2014 | Side support, lower and upper side | Lower side: gluteus medius 73.6, external oblique 37.2, multifidus 33.6, longissimus 19.1, rectus abdominis 12.8. Upper side: gluteus medius 48.1, external oblique 11.7, multifidus 11.3 | PMC4137676 |
| Isear et al. 1997, n=41 (abstract) | Unloaded squat | Vastus medialis 22 to 68, vastus lateralis 21 to 63, hamstrings 4 to 12. No gluteus maximus or rectus femoris figure in the abstract | PubMed 9107637 |
| Neto et al. 2020, Table 2 (review) | Loaded split squat; loaded back squats | Gluteus maximus 70 ± 15 (1 study, n=12); 53.1 ± 25.1 (10 studies) | PMC7039033 |
| Luk et al. 2021, n=43 | Floor bridge, both feet, knees at 90° | Lumbar multifidus 45.3, thoracic erector spinae 34.8, gluteus maximus 21.7, biceps femoris 21.4, rectus abdominis 2.2, rectus femoris 2.0 (peak %MVC; gluteus medius not measured) | PMC8199398 full text |
| Jeon et al. 2026, n=60 (abstract) | Dead bug against crook-lying drawing-in and bird dog | Dead bug gave more transversus/internal oblique and rectus abdominis activity. No numbers printed | PubMed 42960974 |
| Ekstrom, Donatelli, Soderberg 2003, n=30 (abstract) | Prone arm raise overhead (Y); prone horizontal abduction with external rotation (T) | Lower trapezius peaks in the prone overhead raise. Middle trapezius is highest in both. No numbers in the abstract | PubMed 12774999 |
| Ekstrom, Donatelli, Carp 2007, n=30 (abstract) | Side-bridge | Side-bridge can strengthen gluteus medius and external oblique. No numbers in the abstract | PubMed 18560185 |

ExRx pages read: push-up, incline push-up, barbell military press, barbell curl, barbell bent-over row, squat, barbell split squat, barbell stiff-leg deadlift, barbell straight-leg deadlift, barbell hip thrust, side bridge, side plank, cable reverse fly, rear delt inverted row, single-leg hip bridge and suspended hip bridge. ExRx has no page for a band pull-apart, prone Y raise, floor angel, dead bug, hollow hold, band row, band curl or floor double-leg bridge.

## Each exercise

| Exercise | Main | Helping | Basis | Confidence |
|---|---|---|---|---|
| Push-up | Pectoralis major (all heads), front deltoid | Triceps, coracobrachialis, serratus anterior, rectus abdominis | ExRx push-up. Front deltoid promoted: 49.1 against pec 40.8 at 0° (Lin). Clavicular pec 79.1 above sternal 64.5 (Kang). Serratus 45.5 and rectus abdominis 21.8 (Kang) | Measured |
| Incline push-up | Pectoralis major, front deltoid | Triceps, coracobrachialis, serratus anterior | ExRx incline push-up. Front deltoid 41.1 against pec 40.6 at +30° (Lin). Serratus 22.5 (Lin) | Measured |
| Overhead press | Front deltoid | Side deltoid, triceps, coracobrachialis, clavicular pec, middle and lower trapezius, serratus anterior | ExRx military press. No EMG read this session shows the side deltoid matching the front, so it stays helping. Upper trapezius is an ExRx stabiliser with no EMG read, so it stays plain | ExRx only |
| Band pull-apart | Middle and lower trapezius | Upper trapezius, infraspinatus, rear deltoid; rhomboids, teres minor and side deltoid from the nearest ExRx page | Fukunaga measured this exercise. Rhomboids, teres minor and side deltoid were not measured and come from the ExRx cable reverse fly synergists | Measured, plus a proxy page |
| Band row | Lats, lower trapezius, rear deltoid | Middle trapezius, rhomboids, teres major, infraspinatus, teres minor, biceps, brachialis, brachioradialis, sternal pec, erector spinae, multifidus | ExRx bent-over row gives "back, general" as target. That is resolved by the inverted row EMG (Youdas 2016): lats, lower trapezius and rear deltoid are in the top band. Biceps is in the top band but is an ExRx stabiliser, so helping | ExRx, plus proxy EMG (grouped bands, a different exercise) |
| Band curl | Biceps | Brachialis, brachioradialis | ExRx barbell curl | ExRx only |
| Floor Y raise | Lower and middle trapezius | Deltoid (all three parts), serratus anterior, upper trapezius | Ekstrom 2003 direction for the trapezius. The helpers are inferred from the arm raise | Main measured (direction only), helpers inferred |
| Floor angel | Middle and lower trapezius | Rear deltoid, lats, teres major, rhomboids, infraspinatus | Ekstrom 2003 direction for the trapezius. The helpers are inferred from the sweep | Main measured (direction only), helpers inferred |
| Hollow tuck | Rectus abdominis, external oblique | Internal oblique, transversus abdominis | No EMG found for the hollow hold or rock | Inferred |
| Hollow long, hollow | Rectus abdominis, external oblique | Internal oblique, transversus abdominis, iliacus, psoas major, rectus femoris | As above. The longer levers add the hip flexors that hold the legs up | Inferred |
| Dead bug | Rectus abdominis, internal oblique, transversus abdominis | External oblique, iliacus, psoas major, rectus femoris | Jeon 2026 names transversus/internal oblique and rectus abdominis, without numbers. The helpers are inferred | Measured (direction only), helpers inferred |
| Side plank (right side down) | Right external and internal oblique, right gluteus medius | Right multifidus, left gluteus medius | ExRx side plank target is the obliques. Gluteus medius promoted: 73.6 against external oblique 37.2 on the lower side (Youdas 2014). Multifidus 33.6 lower side, gluteus medius 48.1 upper side | Measured |
| Squat | Quadriceps (all four) | Gluteus maximus, adductor magnus, soleus | ExRx squat. Hamstrings 4 to 12 (Isear), so plain. No same-study EMG shows the gluteus maximus matching the quadriceps in an unloaded squat, so it stays helping | Measured, plus ExRx |
| Split squat (left leg in front) | Front-leg quadriceps | Front-leg gluteus maximus, adductor magnus, soleus; back-leg quadriceps | ExRx barbell split squat. Gluteus maximus is strong here (70, loaded, Neto) but no same-study comparison with the quadriceps was read. The back-leg quadriceps are inferred | ExRx, back leg inferred |
| Romanian deadlift | Gluteus maximus, hamstrings | Adductor magnus, erector spinae | ExRx has no RDL page. The two nearest pages: stiff-leg deadlift (target gluteus maximus) and straight-leg deadlift (target hamstrings) | ExRx, two nearest pages |
| Glute bridge | Gluteus maximus | Hamstrings, erector spinae, multifidus | ExRx hip bridges: target gluteus maximus. In Luk 2021 multifidus 45.3 and erector spinae 34.8 are above gluteus maximus 21.7, but they are stabilisers, so helping. Biceps femoris 21.4 | Measured |

## Dropped, or not verified

- "Yun 2017" dead bug values (RA 31.5 to 37.5, EO 35.8 to 48.1, IO 36.6 to 50.0) came from an earlier research pass. No such paper could be found in PubMed or Europe PMC. Treat them as invented. They are not used.
- An earlier draft cited PMC4004121 for double-leg bridge values (gluteus maximus about 25, gluteus medius about 28). That paper is an ACL rehabilitation trial, so the figures are not used and gluteus medius was removed from the bridge.
- Not read, so not used: Ekstrom 2007 per-exercise numbers (only the abstract opened); Saeterbakken and Fimland 2013 deltoid values (only between-condition differences in the abstract); Ekstrom 2003 per-exercise numbers; quadratus lumborum in the side bridge (McGill), so quadratus lumborum stays plain.
- Lehecka 2017 (single-leg bridge) was read and confirmed but is not used, because the guide's bridge is double-leg.
