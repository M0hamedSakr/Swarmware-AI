# SwarmWare AI — دليل مناقشة خوارزميات الذكاء الاصطناعي

دليل مراجعة للفريق قبل مناقشة المشروع مع المشرف. الشرح بالمصري المبسّط، مع الإبقاء على أسماء الخوارزميات والمصطلحات والمعادلات بالإنجليزية. كل وصف هنا مبني على تنفيذ المشروع الحالي؛ الرسوم والأمثلة التعليمية لا تمثل قياسات فعلية.

> **الخلاصة اللي تبدأ بيها:** المشروع لا يستخدم Machine Learning أو Neural Networks. هو بيستخدم خوارزميات بحث كلاسيكية لإيجاد مسار، وMetaheuristics لاختيار توزيع مهام، وبعدها منسّق حتمي يحرّك الروبوتات خطوة بخطوة ويمنع تعارضات الحركة.

## فهرس سريع

- [1. الخوارزميات الموجودة فعلًا](#overview)
- [2. خط سير النظام](#pipeline)
- [3. BFS وDFS وA*](#pathfinding)
- [4. النموذج المشترك لتوزيع المهام](#allocation-model)
- [5. Genetic Algorithm (GA)](#ga)
- [6. Particle Swarm Optimization (PSO)](#pso)
- [7. مقارنة GA وPSO وتقييمهما](#ga-vs-pso)
- [8. مثال توضيحي من المخزن](#example)
- [9. أسئلة متوقعة من المشرف](#qa)
- [10. ورقة التعقيد الزمني والمساحي](#complexity)
- [11. نص عرض مدته نحو خمس دقائق](#speech)
- [12. حدود التنفيذ ومراجع الكود](#limits-sources)

<a id="overview"></a>
## 1. الخوارزميات الموجودة فعلًا

| الخوارزمية | الفئة | المسؤولية الفعلية | مبرر استخدامها في هذا التصميم |
|---|---|---|---|
| Breadth-First Search (BFS) | Graph search | إيجاد أقصر مسار بعدد الحركات على شبكة تكاليفها متساوية. | خط أساس بسيط يضمن أقل عدد خطوات، ومفيد لمقارنة البحث غير الموجّه بالبحث الموجّه. |
| Depth-First Search (DFS) | Graph search | التعمق في فرع ثم الرجوع لفرع آخر حتى يلاقي الهدف أو تنتهي الخلايا الممكنة. | يوضح استراتيجية بحث مختلفة ويعطي مسارًا صالحًا عند وجود طريق، لكنه لا يضمن أقصر طريق. |
| A* Search | Informed graph search | حساب مسار باستخدام تكلفة الوصول وتقدير المسافة المتبقية. | يوجّه البحث نحو الهدف مع الحفاظ على أقصر مسار في شبكة المشروع الحالية. |
| Genetic Algorithm (GA) | Population-based metaheuristic | اقتراح مطابقة بين الروبوتات المتاحة والمهام المنتظرة. | يجرّب حلول توزيع متعددة مع اختيار وتهجين وطفرة، بدون تعداد كل المطابقات. |
| Particle Swarm Optimization (PSO) | Population-based metaheuristic | اقتراح المطابقة نفسها باستخدام جسيمات وتفضيلات مستمرة تتحول لمطابقة منفصلة. | يقارن أسلوب بحث جماعي مختلفًا عن GA لنفس مشكلة التوزيع. |
| Nearest Robot | Greedy heuristic، وليس GA أو PSO | توزيع مباشر داخل المحاكاة بترتيب أولوية المهمة ثم كلفة المسار المعدّلة. | خط أساس سريع للمحاكاة؛ لا يبحث عبر أجيال أو جسيمات. |

**ما الذي ليس موجودًا؟** لا يوجد موديل متعلّم من بيانات، ولا تدريب، ولا تنبؤ بالطلب. كلمة AI هنا تصف البحث والتحسين والاستدلال الخوارزمي، لا تعلّمًا آليًا.

**الفرق الأساسي:** BFS وDFS وA* تختار خلايا الطريق بين نقطة بداية وهدف. GA وPSO تختاران أي روبوت يأخذ أي مهمة. وبعد التوزيع، تستخدم المحاكاة خوارزمية pathfinding المختارة لتوجيه حركة كل روبوت.

مبررات الجدول هي مبررات هندسية يمكن شرحها، وليست ادعاءً بأن الكود يحتوي على دراسة تقارن سبب اختيار المطورين لكل خوارزمية.

<a id="pipeline"></a>
## 2. خط سير النظام: من إعداد المخزن للتحليلات

1. **Warehouse environment:** الشبكة تحتوي خلايا فارغة ورفوفًا وعوائق ومحطات Pickup وDrop-off وروبوتات. الحركة أربعة اتجاهات، وكل حركة خلية واحدة تكلفتها 1.
2. **Task management:** كل مهمة لها Pickup وDrop-off وأولوية وحالة. الموزّع يتعامل مع المهام `Pending` فقط.
3. **Allocation:** الروبوت المؤهل حالته `AVAILABLE` ولا يحمل مهمة حالية. المحاكاة تختار `NEAREST` أو `GA` أو `PSO`، وبحد أقصى مهمة نشطة واحدة لكل روبوت.
4. **A* cost preparation:** نموذج التوزيع يحسب مسافة الروبوت إلى Pickup ثم مسافة Pickup إلى Drop-off باستخدام A*. هذه المسافة المشتركة تستعملها GA وPSO وNearest لحساب الكلفة.
5. **Pathfinding أثناء التنفيذ:** بعد إسناد المهمة، المحاكاة تستخدم خوارزمية المسار المختارة في `Simulation Control` (A* أو BFS أو DFS) لإيجاد الطريق إلى المحطة، وتقترح الخلية التالية.
6. **Multi-robot coordination:** المنسق يقبل حركات متوافقة، ويحجز الوجهات، ويرفض تعارض الخلية نفسها وتبديل المواقع والدورات. الروبوت المرفوض ينتظر ويعيد المحاولة؛ وقد يعيد المنسق توجيه روبوت محجوب أو يطلب من روبوت ساكن إخلاء خلية.
7. **Task execution:** الوصول إلى Pickup ينقل المهمة إلى `In Progress`. الوصول إلى Drop-off يجعلها `Completed` ويحرر الروبوت.
8. **Analytics:** يسجل النظام المسافة والخطوات والانتظار والتعارضات والمهام، ويتيح مقارنة الخوارزميات وتصدير CSV.

### مخطط النظام الفعلي

```mermaid
flowchart TD
    W["بيئة المخزن والروبوتات والمهام"] --> Costs["مصفوفة كلفة المسارات باستخدام A*"]
    W --> Preview["تحسين مستقل من Analytics: GA أو PSO"]
    Costs --> Preview
    Preview --> Rec["توصية مقارنة فقط؛ لا تغيّر قائمة المهام"]
    W --> Sim["بدء المحاكاة"]
    Costs --> Dispatch["موزّع المهام: Nearest أو GA أو PSO"]
    Sim --> Dispatch
    Dispatch --> Assign["إسناد Pending إلى AVAILABLE<br/>مهمة واحدة كحد أقصى لكل روبوت"]
    Assign --> Route["تخطيط الطريق بخوارزمية المستخدم<br/>BFS أو DFS أو A*"]
    Route --> Proposal["اقتراح حركة خلية واحدة في Tick"]
    Proposal --> Coord["تنسيق متعدد الروبوتات<br/>حجز خلايا وحل تعارضات"]
    Coord --> Exec["حركة، Pickup، Delivery، وأحداث"]
    Exec --> Analytics["Analytics وCSV"]
```

**نقطة لازم تتقال بوضوح:** زر تشغيل GA/PSO في صفحة Analytics ينتج توصية ولا يطبقها. لكن اختيار GA أو PSO في `Simulation Control` يجعل منسّق المحاكاة يشغل خوارزمية التوزيع ويطبق الإسناد على المهام داخل الجلسة. في الحالتين، تقدير مسافات التوزيع مبني على A* حتى لو تم اختيار BFS أو DFS لحركة الروبوت.

<a id="pathfinding"></a>
## 3. خوارزميات المسارات: BFS وDFS وA*

### شبكة البحث والمدخلات والمخرجات

واجهة Pathfinding ترسل الخوارزمية، أبعاد الشبكة، الخلايا المحجوبة، `start` و`goal` إلى `POST /api/v1/pathfinding/find`. الرفوف والعوائق فقط هي التي تحجب البحث الثابت؛ الروبوتات الأخرى لا تدخل كعوائق في هذا الطلب. التنسيق الديناميكي بين الروبوتات مسؤولية المحاكاة. `coordination.py` يستدعي نفس دوال البحث المختارة لتخطيط حركة المحاكاة.

الاستجابة تحتوي على `path`, `visited_nodes`, `expanded_nodes`, عددي الزيارة والتوسيع، `path_length`, زمن التنفيذ، وأحداث العرض. `path_length` هو عدد الحركات ولا يشمل خلية البداية. خلية `visited` اكتُشفت وأضيفت للبحث؛ `expanded` أُزيلت من بنية البحث وفُحص جيرانها. بالتالي قد تكون الخلية visited ولم تُوسّع قبل انتهاء البحث.

### Breadth-First Search (BFS)

- **ما هي؟** بحث على مستوى بعد مستوى؛ تتوسع أولًا في الخلايا الأقرب بعدد الخطوات.
- **الهيكل في الكود:** `collections.deque` كـQueue؛ البداية تدخل مرة واحدة، و`parents` تمنع إضافة الخلية مرة أخرى.
- **الخطوات:** ضيف البداية للطابور؛ اسحب أول خلية؛ إذا كانت الهدف أوقف؛ وإلا أضف كل جار صالح لم يُكتشف مع تسجيل أبوه؛ أعد بناء المسار من `parents`.
- **لماذا مناسبة؟** كل ضلع في الشبكة تكلفته حركة واحدة. في هذه الحالة BFS كاملة وتعيد أقل عدد خطوات بين المسارات المتاحة.
- **المدخل/المخرج:** `SearchGrid`, start, goal؛ ثم نتيجة فيها مسار أو `success=false` وأحداث الاكتشاف والتوسيع.
- **المزايا:** بسيطة، كاملة على الشبكة المنتهية، وأمثلية المسار واضحة في شبكة غير موزونة.
- **القيود:** لا تستعمل قرب الهدف، وقد تزور عددًا كبيرًا من الخلايا إذا كان الهدف بعيدًا أو توجد مساحات كثيرة.
- **التعقيد:** `O(V + E)` وقتًا و`O(V)` مساحة. في شبكة بأربعة جيران لكل خلية، `E ≤ 4V`، فيصبح الحد `O(V)`؛ لكن عدد الخلايا التي ستُفحص يعتمد على الهدف والعوائق.
- **الكود:** [bfs.py](../backend/app/algorithms/bfs.py)، [search_types.py](../backend/app/algorithms/search_types.py)، [pathfinding_service.py](../backend/app/algorithms/pathfinding_service.py).

### Depth-First Search (DFS)

- **ما هي؟** تختار فرعًا واحدًا وتتعمق فيه، ثم ترجع عندما لا تجد امتدادًا.
- **الهيكل في الكود:** قائمة Python تستخدم كـStack: `append` للإضافة و`pop` لأخذ آخر عنصر. الجيران تُدفع بترتيب عكسي حتى تكون أولوية السحب: أعلى، يمين، أسفل، يسار.
- **الخطوات:** ابدأ بالخلية؛ اسحب آخر خلية؛ افحص الهدف؛ أضف الجيران غير المكتشفين مع تسجيل الأب؛ استمر حتى تجد الهدف أو يفرغ المكدس.
- **لماذا مناسبة؟** تبين استراتيجية بحث مختلفة وتسمح بمقارنة مسار غير مضمون القصر مع BFS وA*.
- **المزايا:** كاملة على فضاء الخلايا المنتهي هنا بسبب منع إعادة زيارة الخلية؛ وهيكل الـStack بسيط.
- **القيود:** ترتيب الجيران يؤثر في المسار الذي تعثر عليه. قد تتعمق في اتجاه بعيد، لذلك لا تضمن أقصر طريق ولا تضمن توسعات أقل.
- **التعقيد:** `O(V + E)` وقتًا و`O(V)` مساحة مع `parents` ومجموعة الخلايا المكتشفة.
- **الكود:** [dfs.py](../backend/app/algorithms/dfs.py) و[search_types.py](../backend/app/algorithms/search_types.py).

### A* Search

- **ما هي؟** بحث موجّه يرتب الخلايا حسب كلفة الوصول الحالية مع تقدير الكلفة المتبقية.
- **المعادلة الأساسية:** `f(n) = g(n) + h(n)`؛ `g(n)` عدد الحركات من البداية إلى `n`، و`h(n)` تقدير المسافة من `n` إلى الهدف، و`f(n)` مجموعهما.
- **الـHeuristic المستخدمة:** `h(n) = |row_n - row_goal| + |col_n - col_goal|`، وهي Manhattan distance.
- **الخطوات في الكود:** أضف البداية إلى Min-Heap بقيمة `f`; اسحب أقل عنصر؛ إذا توسع سابقًا تجاهله؛ افحص الهدف؛ جرّب الجيران بكلفة `g+1`; إذا وجدت `g` أقل حدّث `parents` و`g_scores` وأضف إدخالًا جديدًا للـHeap.
- **ليه Manhattan؟** الحركة مسموحة أفقيًا ورأسيًا فقط، وكل حركة تكلفتها 1. Manhattan لا تتجاوز المسافة الحقيقية في هذا النموذج، وتحقق شرط الاتساق؛ لذلك A* تعيد أقصر طريق.
- **المزايا:** تستخدم معلومات الاتجاه للهدف، ومع ذلك تظل أمثلية المسار صحيحة مع heuristic المشروع.
- **القيود:** ما زالت قد تفحص مساحة كبيرة، ولا يوجد ضمان أنها أسرع من BFS في كل خريطة. الـHeap يستخدم إدخالات مكررة بدل decrease-key، والعوائق تجعل المسافة التقديرية أقل من أو تساوي المسافة الواقعية.
- **التعقيد الفعلي الآمن:** في الرسم البياني، كل ضلع يُفحص عند توسيع طرفه، والإدخالات المحسنة للـHeap قد تصل إلى `O(E)`. مع Heap ثنائي: حد محافظ `O(V + E log E)` وقتًا و`O(V + E)` مساحة. في مخزن بأربعة جيران، `E = O(V)` فيصبح `O(V log V)` وقتًا و`O(V)` مساحة. هذا حد تنفيذي، وليس ادعاءً بأن A* دائمًا تزور عددًا ثابتًا من الخلايا.
- **الكود:** [astar.py](../backend/app/algorithms/astar.py)، [heuristics.py](../backend/app/algorithms/heuristics.py)، [pathfinding_service.py](../backend/app/algorithms/pathfinding_service.py).

### مقارنة المسارات

| الخاصية | BFS | DFS | A* في SwarmWare |
|---|---|---|---|
| استراتيجية البحث | Queue ومستويات | Stack وعمق | Min-Heap حسب `f`, ثم `h`, ثم ترتيب إدخال ثابت |
| Complete؟ | نعم، على الشبكة المحدودة | نعم، مع منع تكرار الزيارة | نعم لهذا الرسم البياني المنتهي والـheuristic المتسقة |
| أقصر مسار؟ | نعم، لأن كلفة كل حركة متساوية | لا | نعم؛ Manhattan متسقة ومقبولة للشبكة الحالية |
| الحد النظري | `O(V+E)` | `O(V+E)` | التنفيذ الحالي: `O(V+E log E)`؛ شبكة 4 جيران: `O(V log V)` |
| الذاكرة | `O(V)` | `O(V)` | `O(V+E)` بسبب إدخالات Heap؛ شبكة 4 جيران: `O(V)` |
| استخدام مناسب | مرجع أقصر مسار | مقارنة سلوك العمق | المسار الافتراضي الموجّه في المحاكاة |

`Complete` معناها العثور على حل إذا وُجد في شبكة منتهية، مش معناها أقصر حل. `Optimal` معناها أن كلفة الناتج أقل ما يمكن حسب نموذج الحركة المستخدم.

<a id="allocation-model"></a>
## 4. النموذج المشترك لتوزيع المهام

GA وPSO وNearest لا تحل مشكلة اختيار الخلايا في الطريق؛ هي تعمل على مهام وروبوتات. قبلها يبني [allocation_problem.py](../backend/app/algorithms/allocation_problem.py) مصفوفة مسافة.

### المدخلات والقيود

- **روبوت مؤهل:** حالته `AVAILABLE` ولا يحتوي `current_task_id`.
- **مهمة مؤهلة:** حالتها `Pending`.
- كل مهمة تشير إلى Pickup وDrop-off موجودين في المخزن.
- كل حل صالح يخصص على الأكثر مهمة واحدة لكل روبوت، ولا يكرر المهمة على روبوتين.
- المسار يأخذ في الاعتبار الرفوف والعوائق. لا يحسب ازدحام الروبوتات أو زمن الانتظار أو البطارية.

لكل زوج روبوت `r` ومهمة `t`:

`d(r,t) = A*(robot_r, pickup_t) + A*(pickup_t, dropoff_t)`

المسافة بالخطوات؛ خطوة واحدة لكل انتقال خلية. جزء Pickup إلى Drop-off مستقل عن الروبوت، ويخزّن إعداد المسألة النتائج المتكررة في cache. إذا تعذر أي جزء، هذا الزوج غير قابل للوصول.

### دالة اللياقة Fitness الفعلية

الكود يستخدم أوزان أولوية للمسافة:

| Priority | عامل كلفة الطريق |
|---|---:|
| Critical | 0.65 |
| High | 0.82 |
| Medium | 1.00 |
| Low | 1.18 |

والهدف:

```text
fitness = sum(priority_factor(t) * d(r,t) for assigned (r,t))
        + 0.5 * standard_deviation(robot_distance_loads)
        + sum(unassigned_penalty(t) for reachable pending tasks left open)
```

عبء كل روبوت في `robot_distance_loads` هو المسافة المقدّرة للمهمة التي أخذها، أو صفرًا إذا لم يأخذ مهمة. عقوبة ترك مهمة قابلة للوصول هي `10,000 + 4 × rows × cols + 100 × priority_rank`، حيث الرتب Low=1, Medium=2, High=3, Critical=4. المجموع يحاول خفض كلفة الطريق، وتوزيع المسافة بصورة متوازنة، وتجنب ترك شغل ممكن بدون إسناد. الرقم أقل أفضل عند نفس عدد المهام المسندة.

الـ`repair_assignment` يستخدم augmenting-path matching لإصلاح تكرار المهام والأزواج غير الممكنة وملء خانات قابلة للوصول قدر الإمكان مع مراعاة التفضيلات. لا تعتبر قيمة fitness وحدها مقارنة كاملة: endpoint المقارنة يفضّل أولًا عدد مهام أكبر، ثم fitness أقل، ثم مسافة أقل، ثم توازنًا أفضل.

الإعدادات الافتراضية في [optimization.py](../backend/app/models/optimization.py): Population=36، GA Generations=60، PSO Iterations=60، Mutation=0.12، Inertia=0.72، Cognitive=1.49، Social=1.49. يمكن تمرير seed اختياريًا (من 0 إلى 4,294,967,295).

<a id="ga"></a>
## 5. Genetic Algorithm (GA)

### الفكرة وتمثيل الحل

GA يحافظ على مجموعة حلول تسمى Population. الحل الواحد هو **chromosome** طوله عدد الروبوتات المتاحة `R`. قيمة الجين عند فهرس روبوت هي فهرس المهمة المسندة له، و`-1` معناها بدون مهمة. هذا تمثيل خاص بالمشروع؛ مش سلسلة جينات عامة.

### خطوات التنفيذ الفعلية

1. جهّز مرشحًا أوليًا مبنيًا على كلفة المسار والأولوية، ثم كوّن حلولًا عشوائية إضافية. اختيار المهمة العشوائي الأولي له احتمال 0.8 لكل روبوت قابل للوصول.
2. قيّم كل chromosome بدالة اللياقة المشتركة أعلاه.
3. **Selection:** اختيار Tournament؛ يسحب حتى 3 متنافسين ويختار الأقل fitness.
4. **Crossover:** لكل روبوت، يختار الجين من الأب A أو B باحتمال 0.5؛ هذا Uniform Crossover، مش one-point crossover.
5. **Mutation:** لكل روبوت باحتمال `mutation_rate` يغيّر الجين إلى مهمة قابلة للوصول أو `-1`.
6. شغّل `repair_assignment` لإرجاع matching قانوني، ثم قيّم الأفراد الجدد.
7. **Elitism:** احتفظ بالأفضل؛ العدد `max(1, min(3, population_size // 10))`.
8. احتفظ بأفضل حل عُثر عليه خلال الأجيال وأعد assignments وfitness history.

### ما الذي يدخل ويخرج؟

- **Input:** المخزن، قائمة المهام، حالات الروبوتات، `OptimizerParameters`, وseed اختياري.
- **Output:** robot-task pairs المقترحة، أفضل fitness، history، عدد الأجيال، المسافات المقدرة، المهام غير المسندة/غير الممكنة، توزيع العمل ووقت التنفيذ.
- `POST /api/v1/optimization/ga` ترجع نتيجة مستقلة؛ لا تغيّر حالة المهام. داخل المحاكاة، إذا كان allocator هو GA، يستعمل المنسق النتيجة لإسناد مهام الجلسة.

### المزايا والقيود

- يبحث في بدائل كثيرة بدون تعداد كل التركيبات.
- Selection + crossover + mutation تسمح بتكوين حلول جديدة، وelitism يحفظ أفضل حل مكتشف.
- لكنه stochastic ومحدود بـPopulation وGenerations؛ لا يضمن الحل العالمي الأفضل.
- كل روبوت يأخذ مهمة واحدة فقط في الدفعة الحالية. لا يوجد تخطيط ترتيب عدة مهام للروبوت نفسه.
- fitness لا تدخل فيها ازدحامات الوقت الحقيقي أو battery أو زمن تحميل/تفريغ.

**التعقيد:** انظر `C_repair` في ورقة التعقيد. الكلفة لكل جيل مرتبطة بعدد الأفراد `P` وعدد الروبوتات والمهام وعملية الإصلاح؛ لذلك عبارة `O(PG)` وحدها مضللة لأنها تهمل تقييم الحل وإصلاح المطابقة.

**الكود:** [genetic.py](../backend/app/algorithms/genetic.py)، [allocation_problem.py](../backend/app/algorithms/allocation_problem.py)، [optimization_service.py](../backend/app/algorithms/optimization_service.py).

<a id="pso"></a>
## 6. Particle Swarm Optimization (PSO)

### الفكرة وتمثيل الحل

في PSO التقليدي كل Particle يملك `position` و`velocity` ويحتفظ بأفضل نقطة شخصية `pbest` ويتأثر بأفضل نقطة للمجموعة `gbest`. تنفيذ المشروع **Discrete PSO**: كل particle هو مصفوفة درجات تفضيل مستمرة حجمها `R × T`؛ كل خلية تمثل تفضيل إسناد روبوت لمهمة. المصفوفة ليست الإسناد النهائي مباشرة.

### خطوات التنفيذ الفعلية

1. أنشئ `P` جسيمات بمواقع عشوائية وسرعات صغيرة. أول جسيم يبدأ من تفضيلات مبنية على كلفة المسار والعقوبة، وسرعته صفر.
2. حوّل درجات كل جسيم إلى matching: رتّب الأزواج القابلة للوصول حسب الدرجة من الأكبر؛ خذ أعلى زوج ما دام الروبوت والمهمة غير مستخدمين؛ بعدها مرر الناتج إلى augmenting-path repair.
3. قيّم matching بدالة fitness نفسها المستخدمة في GA، وسجّل أفضل position وsolution شخصية وعامة.
4. حدّث السرعة لكل تفضيل:

   `v = w*v + c1*r1*(pbest - x) + c2*r2*(gbest - x)`

   `x = clip(x + v, -4, 4)` و`v` تُحصر بين `-2` و`2`.

   `w` هو Inertia، و`c1` Cognitive، و`c2` Social، و`r1`,`r2` قيم عشوائية جديدة.

5. فكّ ترميز كل position إلى matching منفصل، أصلحه وقيّمه؛ حدّث `pbest` و`gbest` إذا تحسنت اللياقة.
6. بعد عدد Iterations أعد `gbest` وhistory.

### المزايا والقيود

- يقارن طريقة تحسين جماعي مختلفة عن GA؛ المعلومات الشخصية والجماعية توجه البحث.
- في المشروع، التحويل من الدرجات المستمرة إلى الإسناد المنفصل يحتاج sorting ثم matching repair. ده فرق أساسي عن وصف PSO المستمر في بعض الكتب.
- لا يضمن global optimum؛ الأداء يعتمد على seed والحجم والiterations والأوزان.
- يحتاج مصفوفات `P × R × T` للمواقع والسرعات وأفضل المواقع، فيزداد استهلاك الذاكرة مع عدد الأفراد والروبوتات والمهام.
- `POST /api/v1/optimization/pso` توصي فقط؛ أما dispatch داخل المحاكاة فيطبّق الحل إذا اختير PSO كموزّع.

**الكود:** [pso.py](../backend/app/algorithms/pso.py)، [optimization_service.py](../backend/app/algorithms/optimization_service.py)، و[allocation_problem.py](../backend/app/algorithms/allocation_problem.py).

<a id="ga-vs-pso"></a>
## 7. مقارنة GA وPSO وتقييمهما

| وجه المقارنة | GA | PSO في المشروع |
|---|---|---|
| آلية التحسين | Tournament selection, uniform crossover, mutation, elitism. | تحديث سرعة/موضع درجات تفضيل كل زوج روبوت-مهمة. |
| تمثيل الحل | Chromosome منفصل: جين لكل روبوت. | Position مستمر `R×T` ثم decode إلى matching منفصل. |
| الحفاظ على صلاحية الحل | Augmenting-path repair بعد crossover/mutation. | ترتيب درجات الأزواج ثم augmenting-path repair. |
| Parameters | Population, generations, mutation rate. | Population, iterations, inertia, cognitive, social. |
| نقاط القوة | Operators واضحة وسهلة الشرح، مع حفظ النخبة. | يسخّر pbest/gbest ويعطي أسلوب بحث مختلفًا للمقارنة. |
| القيود | حساسية لحجم السكان والأجيال والطفرة؛ stochastic. | تحويل discrete يحتاج decode/repair؛ حساس للمعاملات؛ stochastic. |
| الدور | اقتراح إسناد مهام قابلة للوصول للروبوتات الحالية. | نفس الدور وبنفس دالة fitness في هذه الشيفرة. |

### هل أي واحد منهما يضمن الحل الأمثل؟

لا. كلاهما Metaheuristic ببحث محدود وعشوائية ومعاملات قابلة للضبط. يوجد حلّ ابتدائي موجّه وrepair قوي، لكن لا يوجد برهان أن أفضل حل وصل له هو الحل العالمي الأمثل. لو كانت المسألة صغيرة جدًا يمكن نظريًا تعداد المطابقات للمقارنة، لكن المشروع لا ينفذ exact solver كمرجع أمثل.

### كيف تعمل المقارنة في الكود؟

- `/api/v1/optimization/compare` يحضّر `AllocationProblem` واحدة ويشغّل GA وPSO على نفس المدخلات والمعاملات؛ إن تم تمرير seed فكل خوارزمية تستخدمه مع مولدها العشوائي الخاص.
- ترتيب الجودة هو: **عدد المهام المسندة الأكبر**، ثم **fitness الأقل**، ثم **إجمالي المسافة الأقل**، ثم **الانحراف المعياري الأقل لعبء المسافة**. زمن التنفيذ ليس معيار اختيار الفائز.
- المقارنة الواحدة ليست تجربة إحصائية. للدفاع العلمي، ثبّت الخريطة والمهام والمعاملات، كرر التجربة ببذور متعددة، وبلّغ المتوسط والتشتت مع عدد المهام والمسافات والزمن. الواجهة الحالية تسجل المقارنات الفردية؛ لا تنفذ تلقائيًا batch أو statistical significance test.
- زمن `execution_time_ms` قياس منفرد متأثر بالجهاز والحمل، وليس Big-O ولا نتيجة عامة عن أن GA أو PSO أسرع دائمًا.

**Nearest Robot للمقارنة:** داخل المحاكاة، الكود لا يختار أقرب روبوت إقليديًا مهمةً بعد مهمة. يبني الأزواج الممكنة ويرتبها حسب الأولوية تنازليًا ثم الكلفة المعدّلة للمسار تصاعديًا ثم ID، ويقبل الزوج إذا كان الروبوت والمهمة لم يُستخدما. هذه Greedy baseline وقد تتوقف عند اختيار محلي لا يضمن أفضل matching عالمي.

<a id="example"></a>
## 8. مثال توضيحي من المخزن

المثال شبكة تعليمية **6 صفوف × 8 أعمدة**؛ الإحداثيات `(row, col)` تبدأ من `(0,0)`. القيم هنا توضيحية ولا تمثل نتيجة خوارزمية مقاسة.

```text
      c0 c1 c2 c3 c4 c5 c6 c7
r0    .  .  .  .  .  .  .  .
r1    R1 P1  .  .  #  .  D1 .
r2    .  .  .  S  S  .  .  .
r3    .  .  .  S  S  .  .  .
r4    R2 P2  .  .  #  .  D2 .
r5    .  .  .  .  .  .  .  .
```

`#` عائق، و`S` رف. مثال المهام: `T1: P1 → D1 (High)` و`T2: P2 → D2 (Critical)`. الروبوتان R1 وR2 متاحان. المسارات المحتملة تلف حول العائق؛ الرفوف/العوائق ثابتة بالنسبة لpathfinding.

1. يبني نظام التوزيع المسافات لكل robot-task pair من A* إلى Pickup ثم من Pickup إلى Drop-off.
2. GA أو PSO يقترح matching صالحًا، مثل `R1→T1` و`R2→T2` **إذا أعاد هذا الحل**. لا نفترض أن العشوائية ستعيد هذا التوزيع ولا نعرض أرقام أداء.
3. في المحاكاة ينتقل كل زوج إلى حالة Assigned، ثم يخترع المسار الفعلي باستخدام الخوارزمية التي اخترتها للحركة (BFS/DFS/A*). قد تختلف عن A* المستخدم لتقدير كلفة التوزيع.
4. كل Tick يرسل كل روبوت اقتراح الخلية التالية؛ المنسق يراعي الخلايا المشغولة والوجهات المحجوزة. إذا طلب روبوتان الخلية نفسها، يفوز صاحب الأولوية الدورية لذلك الـTick، والآخر ينتظر. لا يعني ذلك اصطدامًا فعليًا.
5. عند الوصول إلى Pickup تصبح المهمة In Progress؛ وعند Drop-off تصبح Completed ويصير الروبوت Available لمهمة لاحقة.
6. Analytics تعرض عدد الحركات والمسافة والانتظار والمهام والـcollision holds. لا نعتبر نتائج هذا المثال قياسات فعلية.

**مهم:** التحسين لا يحسب الازدحام الحالي ضمن fitness. التناسق مع حركة الروبوتات يحدث بعد الإسناد في المنسق.

<a id="qa"></a>
## 9. أسئلة متوقعة من المشرف

1. **إيه الفرق بين AI Search وOptimization؟** — Search يختار طريقًا من start إلى goal. Optimization يختار أفضل matching بين الروبوتات والمهام وفق fitness.
2. **ليه استخدمتوا BFS؟** — لأنها تعطي أقل عدد خطوات في شبكة غير موزونة، وتصلح baseline واضحًا للمقارنة.
3. **ليه DFS مش مضمون يطلع أقصر مسار؟** — لأنها تتبع أول فرع حسب ترتيب الجيران؛ لا ترتب البحث حسب عدد الخطوات أو المسافة للهدف.
4. **ليه A* موجهة أكثر من BFS؟** — لأنها تستخدم `g+h` وتفضّل الخلايا التي تبدو أقرب للهدف. لكنها ليست مضمونة أسرع في كل خريطة.
5. **ما هي Heuristic؟** — تقدير للمسافة/الكلفة المتبقية يساعد الخوارزمية في ترتيب البحث؛ في الكود هي Manhattan distance.
6. **ليه Manhattan distance؟** — الحركة أربعة اتجاهات وتكلفتها 1؛ مجموع فرق الصف والعمود لا يبالغ في المسافة الحقيقية، لذلك هو admissible ومتسق هنا.
7. **معنى `g(n)`, `h(n)`, `f(n)`؟** — `g` كلفة البداية إلى n، `h` تقدير n للهدف، و`f=g+h` الأولوية التي يرتب بها A*.
8. **إيه الفرق بين Pathfinding وTask Allocation؟** — الأول يحدد خلايا الطريق؛ الثاني يحدد الروبوت الذي ينفذ المهمة.
9. **ليه GA؟** — لأنها تستكشف مجموعة حلول توزيع بأدوات selection/crossover/mutation بدل تعداد كل المطابقات.
10. **ما هو Chromosome هنا؟** — مصفوفة طولها عدد الروبوتات المتاحة؛ كل خانة فهرس مهمة أو `-1`.
11. **ما هي Fitness؟** — مقياس يقل كلما تحسنت جودة الحل؛ تجمع كلفة المسافة المعدلة بالأولوية وتوازن أحمال المسافة وعقوبات المهام القابلة للوصول التي لم تسند.
12. **ما هي Mutation؟** — تغيير جين روبوت باحتمال mutation rate إلى مهمة ممكنة أو `-1`، ثم إصلاح التوزيع.
13. **ليه Elitism؟** — عشان أفضل فرد/أفراد لا يضيعوا أثناء تكوين الجيل الجديد؛ هنا العدد واحد على الأقل وبحد أقصى ثلاثة وفق حجم population.
14. **ما هي PSO؟** — تحسين جماعي؛ كل particle يعدّل position/velocity حسب تجربته الأفضل `pbest` وأفضل تجربة جماعية `gbest`.
15. **ما معنى pbest وgbest؟** — pbest أفضل position وجدها particle نفسه؛ gbest أفضل position وجدها أي particle حتى الآن.
16. **ما الفرق بين GA وPSO؟** — GA ينتج أفرادًا من selection وcrossover وmutation؛ PSO يحدث درجات position/velocity ثم يفكها إلى matching منفصل.
17. **هل PSO هنا مستمرة أم منفصلة؟** — تحديث الدرجات مستمر، لكن المطلوب إسناد منفصل؛ الكود يرتب درجات robot-task ثم يطبق matching repair.
18. **هل GA أو PSO يضمنان global optimum؟** — لا. هما metaheuristics عشوائيتان بوقت بحث محدود؛ تعيدان أفضل حل وجدته كل واحدة.
19. **كيف تمنعون إعطاء روبوت أكثر من مهمة؟** — تمثيل chromosome له gene واحد لكل روبوت، و`repair_assignment` يحل matching؛ كذلك يمنع تكرار المهمة.
20. **كيف تمنعون حركتين متعارضتين؟** — يجمع المنسق destination proposals، يرتب المتنافسين بأولوية ID دورية حسب tick، ويرفض التبديل والدورات؛ الروبوت المرفوض ينتظر.
21. **هل Collision Avoidance يعني مفيش أي Deadlock؟** — لا. يمنع الحركات المتعارضة المقبولة في الـTick، لكنه قد يسجل انتظارًا أو حالة STALLED عند استمرار الحجب.
22. **ماذا يحدث إذا لم يوجد مسار؟** — pathfinding يرجع `success=false`. optimizer يسجل المهمة كـunreachable إذا لم يصل لها أي روبوت متاح؛ أما عند عدم وجود روبوت متاح فيرجع بلا assignments. المحاكاة قد تصبح STALLED إذا لم يوجد إسناد ممكن.
23. **ليه A* يحسب مسافة التوزيع لو اخترنا BFS للحركة؟** — التنفيذ الحالي يستخدم A* في تجهيز كلفة GA/PSO/Nearest، ويستخدم اختيار المستخدم لاحقًا لمسار الحركة. ده فصل بين تقدير التوزيع وتوجيه التنفيذ.
24. **كيف تقارنوا GA وPSO؟** — على نفس المسألة والمعاملات؛ الجودة أولًا بعدد المهام المسندة، ثم fitness ثم المسافة ثم توازن العمل. نقيس الزمن كقيمة مساعدة، ونحتاج بذور متعددة قبل تعميم استنتاج.
25. **هل `visited` و`expanded` نفس الشيء؟** — لا. visited اكتشفت؛ expanded أُزيلت من Frontier وفُحصت جيرانها.
26. **هل النظام يتعلم من عمليات التسليم؟** — لا يوجد تدريب أو تحديث نموذج. التحليلات تسجل أحداثًا ومقاييس، لكن لا تستخدم لتدريب خوارزمية تعلم آلي.
27. **هل أقرب روبوت هو أقل Manhattan؟** — لا بالضرورة. baseline يرتب الأولوية ثم كلفة route كاملة المعدلة، والتي تحتوي مسافتي الروبوت-Pickup وPickup-Drop-off.
28. **هل الـfitness تقيس وقت التنفيذ؟** — لا. Fitness جودة الحل؛ `execution_time_ms` قياس وقت منفصل، و`path_preprocessing_time_ms` تجهيز مسافات A* منفصل أيضًا.
29. **ما القيود التي لا تدخل في التوزيع؟** — لا توجد كلفة ازدحام/انتظار، طاقة البطارية، سعة حمل أو عدة مهام مرتبة للروبوت الواحد.
30. **هل مقارنة واحدة تثبت أن خوارزمية أفضل؟** — لا. نحتاج نفس المدخلات وتكرارًا ببذور متعددة وملخصًا إحصائيًا؛ المقارنة الموجودة تنفذ تجربة واحدة لكل خوارزمية.

<a id="complexity"></a>
## 10. ورقة التعقيد الزمني والمساحي

هذه مرجعية سريعة؛ `V` عدد الخلايا القابلة للحركة، `E` عدد وصلات الجيران (في شبكة 4 اتجاهات `E≤4V`)، `R` الروبوتات المتاحة، `T` المهام المنتظرة، `F≤RT` أزواج الروبوت-المهمة الممكنة، `P` Population، `G` Generations، `I` Iterations. في شبكة فارغة لا يزيد عدد الجيران عن 4.

| الخوارزمية/المرحلة | وقت التنفيذ النظري من بنية الكود | الذاكرة الإضافية | الافتراض / ملاحظة |
|---|---|---|---|
| BFS | `O(V+E)` | `O(V)` | graph traversal مع كل جار مرة واحدة. |
| DFS | `O(V+E)` | `O(V)` | الجيران لا يعاد اكتشافهم؛ النتيجة ليست بالضرورة optimal. |
| A* الفعلي | `O(V + E log E)` حد محافظ | `O(V+E)` | Binary heap بإدخالات مكررة عند تحسن g؛ على grid بأربعة جيران: `O(V log V)` و`O(V)`. |
| تجهيز مسافات التوزيع | `O((RT+T) × (V + E log E))` حد أعلى | `O(V+E+RT+T)` | بحد أقصى `RT` استعلام robot→pickup و`T` pickup→drop-off؛ يوجد cache للأزواج المتكررة. |
| Nearest greedy | `O(RT log(RT))` بعد تجهيز الكلفة | `O(RT)` | ينشئ الأزواج الممكنة ويرتبها ثم يأخذ أول زوج غير مستخدم. |
| GA | عرّف `Crepair = O(R²T log(T+1) + RF)`. بعدها `O(P(RT+Crepair) + GP(log P + RT+Crepair))`. | `O(PR+RT)` | حد محافظ لأن repair يعيد ترتيب قوائم المهام داخل augmenting recursion؛ يحوي العمل الفعلي لكل جيل، لا `PG` فقط. |
| PSO | عرّف `Cdecode = O(F log(F+1) + Crepair)`. بعدها `O(PRT + P Cdecode + IP(RT+Cdecode))`. | `O(PRT+PR+RT)` | يحسب تحديثات مصفوفات كل الجسيمات، sorting للأزواج الممكنة، ثم repair. |

`Crepair` حد محافظ لنسخة `repair_assignment` الحالية: لكل جذر matching قد يعاد تكوين/ترتيب قوائم التفضيل لروبوتات أثناء augmenting paths؛ `RF` حد المسح المرتبط بالأزواج الممكنة. `Cdecode` يضيف ترتيب درجات PSO. قد تكون المدخلات العملية أصغر بكثير من حدود أسوأ حالة.

### تعقيد التنفيذ غير تعقيد القياس

- Big-O يصف نمو العمل مع حجم المسألة، ولا يقول إن نتيجة واحدة ستستغرق عددًا معينًا من milliseconds.
- `execution_time_ms` يُقاس في تشغيل واحد ويتغير حسب المعالج والحمل والمدخلات. لا يوجد في المشروع benchmark إحصائي جاهز يثبت متوسط تفوق خوارزمية.
- `path_preprocessing_time_ms` يحصي وقت تجهيز مسافات A* قبل تشغيل GA أو PSO، ويجب عدم خلطه مع زمن الخوارزمية نفسها.

<a id="speech"></a>
## 11. نص عرض مدته نحو خمس دقائق

### English script

> **Problem statement.** SwarmWare AI is a local simulation of a grid-based warehouse. Robots receive pickup and drop-off tasks, move through aisles, and must share cells safely. The project studies the decision process in software; it does not control physical robots.
>
> **AI techniques.** We separate two decisions. BFS, DFS, and A* solve pathfinding on a four-neighbor, unit-cost grid. GA and a discrete form of PSO propose task-to-robot assignments. We also provide a greedy Nearest Robot allocator as a baseline. These are classical search and optimization methods, not trained machine-learning models.
>
> **Why each method.** BFS gives a shortest-path reference when all moves cost one. DFS demonstrates depth-first exploration but does not promise a shortest route. A* uses `f(n)=g(n)+h(n)` and Manhattan distance, which is admissible and consistent for our movement model. For allocation, GA explores chromosomes through tournament selection, uniform crossover, mutation, repair, and elitism. PSO updates particle preference scores using personal and global bests, then decodes the scores into a valid matching.
>
> **How they work together.** The allocation layer estimates robot-to-pickup and pickup-to-drop-off distances with A*. It assigns at most one pending task to each available robot. The selected pathfinder then calculates routes during simulation. The Analytics optimizer is a separate recommendation tool; the live dispatcher applies assignments only when the simulation uses Nearest, GA, or PSO.
>
> **Coordination.** Each tick, robots propose a next cell. The coordinator resolves duplicate destinations with rotating priority, rejects swaps and movement cycles, reserves accepted cells, and makes blocked robots wait or retry. This prevents conflicting accepted moves in a tick, but it does not guarantee that every map avoids deadlock.
>
> **Evaluation.** We compare algorithms on the same warehouse, tasks, and parameters. The comparison first considers the number of tasks assigned, then fitness, route distance, and workload balance. Runtime is a separate machine-dependent measurement. A single stochastic run is not evidence of general superiority, so a research evaluation should repeat several seeds and report averages and variation.
>
> **Limitations.** The allocator plans only the next one-task-per-robot matching. Its fitness does not include live congestion, waiting, battery, or task sequences. GA and PSO are not globally optimal solvers. Our results are simulation outputs, not warehouse field measurements.

### الشرح بالمصري

> **المشكلة.** SwarmWare AI محاكاة محلية لمخزن عبارة عن Grid. الروبوتات تستلم مهام من Pickup إلى Drop-off، وتتحرك في الممرات من غير ما تتعارض على الخلايا. المشروع بيجرب القرارات جوه برنامج، مش بيتحكم في روبوت حقيقي.
>
> **الخوارزميات.** فصلنا قرارين: BFS وDFS وA* لإيجاد الطريق على شبكة الحركة فيها أربع اتجاهات وتكلفة كل خطوة واحدة. GA ونسخة Discrete PSO لاختيار روبوت لكل مهمة. وفيه Nearest Robot كطريقة Greedy للمقارنة. دول خوارزميات بحث وتحسين كلاسيكية؛ مفيش نموذج اتدرّب على بيانات.
>
> **ليه كل واحدة؟** BFS مرجع لأقصر طريق لما كل خطوة نفس التكلفة. DFS بتوضح بحث العمق لكنها مش مضمونة لأقصر طريق. A* تجمع تكلفة اللي مشيناه `g` مع تقدير المسافة الباقية `h` باستخدام Manhattan؛ وده مناسب للحركة الحالية وبيحافظ على optimal path. في التوزيع، GA تطور مجموعة حلول بـselection وcrossover وmutation وrepair وelitism. PSO تحدّث تفضيلات الجسيمات حسب أحسن حل شخصي وأحسن حل عام، وبعدها تحولها لتوزيع صالح.
>
> **التكامل.** قبل التوزيع، الكود يستخدم A* لتقدير مسافة الروبوت للـPickup وبعدها للـDrop-off. كل روبوت ياخد مهمة واحدة كحد أقصى في الجولة. بعد الإسناد، pathfinder اللي اخترناه للمحاكاة يحسب مسار الحركة. نتيجة GA/PSO في Analytics توصية فقط؛ الإسناد الفعلي يحصل لما نختار allocator في Simulation Control ونشغل المحاكاة.
>
> **التنسيق.** في كل Tick كل روبوت يقترح الخلية التالية. المنسق يحسم طلبات نفس الخلية بأولوية دورية، ويرفض تبديل أماكن الروبوتات والدورات، ويحجز الحركة المقبولة. الروبوت اللي يتمنع ينتظر ويعيد المحاولة. ده يمنع حركة متعارضة تتقبل في نفس الخطوة، لكنه مش ضمان إن أي خريطة هتتفادى الـdeadlock.
>
> **التقييم.** نقارن على نفس المخزن والمهام والمعاملات. الأول عدد المهام اللي اتسندت، بعده fitness والمسافة وتوازن الشغل. زمن التنفيذ قياس منفصل وبيعتمد على الجهاز. تشغيل واحد عشوائي مش دليل تفوق عام؛ الدراسة الجيدة تكرر seeds وتسجل المتوسط والتشتت.
>
> **الحدود.** التوزيع الحالي بيخطط لجولة المهمة التالية، ومهمة واحدة لكل روبوت. الـfitness مش داخله ازدحام لحظي أو بطارية أو ترتيب عدة مهام. GA وPSO مش مضمونين للحل الأمثل عالميًا، والنتائج محاكاة مش قياسات مخزن حقيقي.

<a id="limits-sources"></a>
## 12. حدود التنفيذ ومراجع الكود

### قيود لازم نذكرها بأمانة

- BFS/DFS/A* تبحث في مخزن ثابت؛ الروبوتات لا تُرسل كـblocked cells إلى pathfinding API. المنسق يعالج تداخل حركة الروبوتات وقت التشغيل.
- A* هو مصدر مسافات التوزيع دائمًا، حتى لو اختار المستخدم BFS أو DFS لتخطيط الحركة.
- كلفة التوزيع لا تشمل ازدحامًا أو زمن انتظار أو بطارية أو حملًا أو تسلسل مهام للروبوت الواحد.
- أقصى إسناد في الحل الواحد هو مهمة لكل روبوت متاح؛ ما فيش multi-stop route schedule ولا exact optimization.
- GA/PSO stochastic ولا يضمنان global optimum. مقارنة Analytics تنفذ تجربة واحدة لكل خوارزمية ولا تعرض تقريرًا إحصائيًا متعدد البذور.
- زمن التنفيذ المعروض قياس run، مش إثبات أكاديمي لتفوق خوارزمية.
- زر GA/PSO في Analytics لا يغير المهام؛ allocator GA/PSO في المحاكاة هو الذي يطبق الإسناد.
- توجد Nearest Robot كخيار Greedy في المحاكاة، وهي baseline وليست واحدة من خوارزميات pathfinding أو population-based optimization الخمس.
- التنسيق يحجز الحركات ويمنع وجهة مزدوجة وتبديلات/دورات في tick، لكنه قد يترك النظام Waiting أو STALLED عند استمرار الحجب.
- لا توجد نتائج تجارب فعلية مرفقة بهذا الدليل. الأرقام/المعاملات المذكورة defaults من الشيفرة، أما أمثلة المسارات والمهام فتوضيحية.

### خريطة المصدر

| الجزء | ملفات التنفيذ |
|---|---|
| BFS / DFS / A* والـheuristic والـgrid | [bfs.py](../backend/app/algorithms/bfs.py)، [dfs.py](../backend/app/algorithms/dfs.py)، [astar.py](../backend/app/algorithms/astar.py)، [heuristics.py](../backend/app/algorithms/heuristics.py)، [search_types.py](../backend/app/algorithms/search_types.py) |
| Pathfinding API والمدخلات والتحقق | [pathfinding_service.py](../backend/app/algorithms/pathfinding_service.py)، [pathfinding route](../backend/app/api/routes/pathfinding.py)، [pathfinding models](../backend/app/models/pathfinding.py) |
| Fitness وإصلاح matching والمسافات | [allocation_problem.py](../backend/app/algorithms/allocation_problem.py)، [optimization models](../backend/app/models/optimization.py) |
| GA وPSO ومقارنة النتائج | [genetic.py](../backend/app/algorithms/genetic.py)، [pso.py](../backend/app/algorithms/pso.py)، [optimization_service.py](../backend/app/algorithms/optimization_service.py)، [optimization route](../backend/app/api/routes/optimization.py) |
| Dispatch وحالات الروبوت والتصادم | [coordination.py](../backend/app/simulation/coordination.py)، [simulation models](../backend/app/models/simulation.py) |
| ربط الواجهة بهذه الأدوات | [PathfindingPanel.tsx](../frontend/src/simulation/PathfindingPanel.tsx)، [TaskAllocationOptimizer.tsx](../frontend/src/components/analytics/TaskAllocationOptimizer.tsx)، [WarehouseSimulationPage.tsx](../frontend/src/pages/WarehouseSimulationPage.tsx) |

### مصطلحات سريعة

- **Frontier / Open set:** الخلايا التي اكتُشفت ولم تُعالج بعد.
- **Visited:** اكتُشفت واتسجلت؛ لا تعني دائمًا أنها expanded.
- **Expanded:** اتسحبت من Frontier وتم فحص جيرانها.
- **Heuristic:** تقدير للمسافة المتبقية إلى الهدف.
- **Chromosome:** حل GA؛ خانة لكل روبوت.
- **Fitness:** رقم يقارن جودة حلول التوزيع، الأقل أفضل مع مراعاة عدد المهام المسندة.
- **Repair:** تحويل اقتراح ربما به تكرارات إلى matching صالح.
- **pbest / gbest:** أفضل حل شخصي للجسيم وأفضل حل عام في PSO.
- **Tick:** خطوة واحدة من المحاكاة.
