# SwarmWare AI — ورقة مراجعة الخوارزميات

**الملخص:** BFS/DFS/A* تبحث عن مسار. GA/PSO تقترح توزيع المهام. `Nearest Robot` موزّع Greedy. مفيش Machine Learning model متدرّب في المشروع.

## الخوارزميات ودورها

| الخوارزمية | الدور في المشروع | الفكرة اللي تتحفظ |
|---|---|---|
| BFS | أقصر مسار على Grid غير موزونة | Queue، مستوى بمستوى، optimal للحركات المتساوية. |
| DFS | مسار صالح / مقارنة استراتيجية بحث | Stack، يتعمق؛ مش مضمون أقصر مسار. |
| A* | pathfinding الافتراضي وتقدير مسافات التوزيع | يختار حسب `f=g+h` مع Manhattan distance. |
| GA | اقتراح assignment للروبوتات المتاحة | Chromosome ثم selection, crossover, mutation, repair, elitism. |
| PSO | اقتراح نفس assignment بأسلوب جماعي آخر | Position/velocity ثم pbest/gbest؛ الدرجات تتحول إلى matching منفصل. |
| Nearest Robot | Greedy allocator للمحاكاة | يرتب الأولوية ثم كلفة المسار المعدّلة؛ مش optimization عالمي. |

## المعادلات الأساسية

```text
A*:       f(n) = g(n) + h(n)
Manhattan h = |row_n - row_goal| + |col_n - col_goal|

PSO:      v = w*v + c1*r1*(pbest - x) + c2*r2*(gbest - x)
          x = clip(x + v, -4, 4); v is clipped to [-2, 2]

Assignment route distance:
          d(r,t) = A*(robot_r, pickup_t) + A*(pickup_t, dropoff_t)

Fitness:  priority-weighted route cost
          + 0.5 * std(robot distance loads)
          + penalties for reachable tasks left unassigned
```

أوزان المسار: Critical `0.65`، High `0.82`، Medium `1.00`، Low `1.18`. كل حل يخصص مهمة واحدة بحد أقصى لكل روبوت؛ ولا يسمح بتكرار المهمة.

## التعقيد — ملخص

`V` خلايا قابلة للحركة، `E` وصلات الجيران، `R` روبوتات متاحة، `T` مهام Pending، `F≤RT` أزواج ممكنة، `P` Population، `G` Generations، `I` Iterations.

| الخوارزمية | الزمن | الذاكرة | تذكّر |
|---|---|---|---|
| BFS | `O(V+E)` | `O(V)` | شبكة 4 اتجاهات: عدد الجيران محدود. |
| DFS | `O(V+E)` | `O(V)` | كاملة هنا؛ غير optimal. |
| A* الفعلي | `O(V + E log E)`؛ grid: `O(V log V)` | `O(V+E)`؛ grid: `O(V)` | Heap بإدخالات مكررة؛ Manhattan متسقة. |
| GA | `Crepair=O(R²T log(T+1)+RF)`؛ `O(P(RT+Crepair)+GP(logP+RT+Crepair))` | `O(PR+RT)` | repair يعيد ترتيب قوائم التفضيل؛ لا تختزلها إلى `O(PG)`. |
| PSO | `Cdecode=O(F log(F+1)+Crepair)`؛ `O(PRT+P*Cdecode+IP(RT+Cdecode))` | `O(PRT+PR+RT)` | كل جسيم يحدّث مصفوفة robot-task ثم يفكها ويصلح matching. |

`Crepair` و`Cdecode` حدود محافظة لتفاصيل التنفيذ؛ الشرح والاشتقاق في [دليل المناقشة الأكاديمي](AI-ALGORITHMS-DISCUSSION-GUIDE.md#complexity). تجهيز المسافات يضيف حتى `RT+T` استعلامات A*، مع cache للأزواج المتكررة.

## فروق مهمة للمناقشة

- **BFS vs DFS:** BFS أقصر مسار بتكلفة خطوات متساوية؛ DFS لا تضمن القصر.
- **BFS vs A*:** الاثنين optimal هنا؛ A* تستخدم heuristic، لكن مش مضمون تكون أسرع في كل مدخل.
- **Pathfinding vs Allocation:** اختيار الخلايا مقابل اختيار الروبوت للمهمة.
- **GA vs PSO:** GA تطور chromosomes عبر genetic operators؛ PSO يحدّث تفضيلات مستمرة ثم يحولها لإسناد منفصل.
- **الـOptimizer والـSimulation:** نتيجة GA/PSO المستقلة في Analytics توصية فقط؛ اختيار GA/PSO داخل Simulation Control يطبق التوزيع فعليًا.
- **مسافة allocation:** تُقدّر بـA* دائمًا، حتى لو تحرك الروبوت بـBFS أو DFS.
- **التصادم:** المنسق يقبل حركات متوافقة ويرفض الوجهات المتكررة والتبديلات/الدورات؛ هذا لا يضمن غياب deadlock على كل خريطة.
- **الأمثلية:** GA/PSO لا يضمنوا global optimum؛ مقارنة واحدة لا تثبت تفوقًا إحصائيًا.

## كلمات لازم تعرفها

`Frontier` الخلايا المنتظرة · `Visited` خلية اكتُشفت · `Expanded` خلية فُحص جيرانها · `Heuristic` تقدير للمسافة الباقية · `Chromosome` حل GA · `Fitness` درجة الحل (الأقل أفضل عند تساوي عدد المهام) · `pbest/gbest` أفضل موضع شخصي/جماعي في PSO · `Tick` خطوة محاكاة · `Repair` تصحيح الإسناد ليبقى matching صالحًا.

**مصادر التنفيذ:** [خوارزميات البحث](../backend/app/algorithms/pathfinding_service.py)، [GA وPSO](../backend/app/algorithms/genetic.py)، [PSO](../backend/app/algorithms/pso.py)، [دالة اللياقة والإسناد](../backend/app/algorithms/allocation_problem.py)، [التنسيق والتصادم](../backend/app/simulation/coordination.py).
