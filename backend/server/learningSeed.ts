import type {
  FlashcardRating,
  PracticeDifficulty,
  PracticeExerciseType,
} from '../../shared/types';

export interface DbQuiz {
  id: string;
  tenantId: string;
  title: string;
  category: string;
  topic: string;
  description: string;
  createdBy: string;
  createdAt: string;
}

export interface DbQuizQuestion {
  id: string;
  tenantId: string;
  quizId: string;
  questionText: string;
  explanation: string;
  orderIndex: number;
}

export interface DbQuizOption {
  id: string;
  quizId: string;
  questionId: string;
  optionText: string;
  isCorrect: boolean;
  orderIndex: number;
}

export interface DbQuizAttempt {
  id: string;
  tenantId: string;
  studentId: string;
  quizId: string;
  quizTitle: string;
  category: string;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unansweredCount: number;
  scorePercent: number;
  performanceStatus: string;
  startedAt: string;
  submittedAt: string;
}

export interface DbQuizResponse {
  id: string;
  tenantId: string;
  studentId: string;
  attemptId: string;
  questionId: string;
  selectedOptionId: string | null;
  isCorrect: boolean;
}

export interface DbFlashcardDeck {
  id: string;
  tenantId: string;
  studentId: string;
  title: string;
  subject: string;
  description: string;
  isTemplate: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DbFlashcard {
  id: string;
  tenantId: string;
  studentId: string;
  deckId: string;
  title: string;
  subject: string;
  topic: string;
  frontQuestion: string;
  backAnswer: string;
  easeLevel: 'new' | FlashcardRating;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: string;
  lastReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DbFlashcardReview {
  id: string;
  tenantId: string;
  studentId: string;
  cardId: string;
  deckId: string;
  rating: FlashcardRating;
  scheduledDays: number;
  reviewedAt: string;
  nextReviewAt: string;
}

export interface DbPracticeCategory {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  kind: 'programming' | 'theory' | 'hybrid';
  description: string;
}

export interface DbPracticeQuestion {
  id: string;
  tenantId: string;
  categoryId: string;
  categoryName: string;
  exerciseType: PracticeExerciseType;
  difficulty: PracticeDifficulty;
  title: string;
  description: string;
  inputFormat: string;
  expectedOutput: string;
  sampleInput: string;
  sampleOutput: string;
  explanation: string;
  starterCode: string;
  evaluationCriteria: string[];
  keywords: string[];
  createdBy: string;
  createdAt: string;
}

export interface DbPracticeSubmission {
  id: string;
  tenantId: string;
  studentId: string;
  questionId: string;
  exerciseType: PracticeExerciseType;
  submittedCodeOrText: string;
  submissionMode: 'manual-code-review' | 'criteria-check' | 'instructor-review';
  submittedAt: string;
}

export interface DbPracticeResult {
  id: string;
  tenantId: string;
  studentId: string;
  submissionId: string;
  questionId: string;
  status: 'Completed' | 'Pending Review' | 'Needs Improvement';
  scorePercent: number;
  matchedCriteria: string[];
  missingCriteria: string[];
  feedback: string;
  evaluatedBy: 'criteria-engine' | 'admin' | 'manual-pending';
  evaluatedAt: string;
}

export interface DbMockTest {
  id: string;
  tenantId: string;
  title: string;
  description: string;
  category: string;
  durationMinutes: number;
  marksPerQuestion: number;
  totalMarks: number;
  passingPercentage: number;
  negativeMarkingEnabled: boolean;
  negativeMarksPerWrong: number;
  allowRetake: boolean;
  isPublished: boolean;
  createdBy: string;
  createdAt: string;
}

export interface DbMockTestQuestion {
  id: string;
  tenantId: string;
  testId: string;
  questionText: string;
  explanation: string;
  orderIndex: number;
}

export interface DbMockTestOption {
  id: string;
  testId: string;
  questionId: string;
  optionText: string;
  isCorrect: boolean;
  orderIndex: number;
}

export interface DbMockTestAttempt {
  id: string;
  tenantId: string;
  studentId: string;
  testId: string;
  testTitle: string;
  category: string;
  status: 'in_progress' | 'submitted' | 'auto_submitted';
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  timeTakenSeconds: number;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unansweredCount: number;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  passed: boolean;
  passingPercentage: number;
  negativeMarkingEnabled: boolean;
  negativeMarksPerWrong: number;
  marksPerQuestion: number;
  allowRetake: boolean;
}

export interface DbMockTestResponse {
  id: string;
  tenantId: string;
  studentId: string;
  attemptId: string;
  questionId: string;
  selectedOptionId: string | null;
  markedForReview: boolean;
  isCorrect: boolean | null;
  marksAwarded: number;
  updatedAt: string;
}

export function createLearningSeedData(tenantId: string, elenaId: string) {
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const yesterday = new Date(nowDate.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const twoDaysAhead = new Date(nowDate.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString();
  const fiveDaysAhead = new Date(nowDate.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString();

  /* ---------------- Quizzes ---------------- */
  const quizzes: DbQuiz[] = [
    {
      id: 'quiz-dsa-trees',
      tenantId,
      title: 'Trees, Graphs & Asymptotic Analysis',
      category: 'Data Structures',
      topic: 'Trees & Traversals',
      description: 'Core time complexities, BST invariants, and graph traversal properties.',
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'quiz-dbms-norm',
      tenantId,
      title: 'Relational Algebra & Normalization',
      category: 'DBMS',
      topic: 'Normal Forms & ACID',
      description: '1NF through BCNF decomposition, functional dependencies, and transaction isolation.',
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'quiz-py-core',
      tenantId,
      title: 'Python Data Model & Comprehensions',
      category: 'Python',
      topic: 'Iterators, Mutability & Scopes',
      description: 'Mutables vs immutables, generators, closures, and dictionary complexity.',
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'quiz-se-sdlc',
      tenantId,
      title: 'Software Engineering & Testing Strategies',
      category: 'Software Engineering',
      topic: 'SDLC, Coupling & Verification',
      description: 'Cohesion vs coupling, white-box/black-box testing, and agile estimation.',
      createdBy: 'admin-root',
      createdAt: now,
    },
  ];

  const quizQuestions: DbQuizQuestion[] = [
    // Quiz 1: DSA
    {
      id: 'qq-dsa-1',
      tenantId,
      quizId: 'quiz-dsa-trees',
      questionText: 'Which traversal of a Binary Search Tree yields keys in ascending sorted order?',
      explanation: 'In-order traversal visits Left subtree, Root, then Right subtree, producing sorted keys in a valid BST.',
      orderIndex: 1,
    },
    {
      id: 'qq-dsa-2',
      tenantId,
      quizId: 'quiz-dsa-trees',
      questionText: 'What is the worst-case time complexity of searching in a balanced AVL tree with n nodes?',
      explanation: 'AVL trees maintain O(log n) height via rotations after insertions and deletions.',
      orderIndex: 2,
    },
    {
      id: 'qq-dsa-3',
      tenantId,
      quizId: 'quiz-dsa-trees',
      questionText: 'Which data structure is used by Breadth-First Search (BFS) to track frontier vertices?',
      explanation: 'BFS explores vertices level by level using a FIFO Queue.',
      orderIndex: 3,
    },
    {
      id: 'qq-dsa-4',
      tenantId,
      quizId: 'quiz-dsa-trees',
      questionText: 'In a max-heap stored as a 0-indexed array, what is the index of the left child of node i?',
      explanation: 'For 0-indexed binary heaps, children of node i live at 2i + 1 and 2i + 2.',
      orderIndex: 4,
    },
    {
      id: 'qq-dsa-5',
      tenantId,
      quizId: 'quiz-dsa-trees',
      questionText: 'Which algorithm finds shortest paths in a weighted graph with non-negative edge weights?',
      explanation: 'Dijkstra uses a priority queue to greedily finalize shortest paths when all edge weights are >= 0.',
      orderIndex: 5,
    },

    // Quiz 2: DBMS
    {
      id: 'qq-dbms-1',
      tenantId,
      quizId: 'quiz-dbms-norm',
      questionText: 'A relation is in Second Normal Form (2NF) if it is in 1NF and has no:',
      explanation: '2NF eliminates partial functional dependencies where non-prime attributes depend on part of a composite candidate key.',
      orderIndex: 1,
    },
    {
      id: 'qq-dbms-2',
      tenantId,
      quizId: 'quiz-dbms-norm',
      questionText: 'Which ACID property guarantees that committed changes survive a power failure?',
      explanation: 'Durability ensures committed transactions persist in non-volatile storage via write-ahead logs.',
      orderIndex: 2,
    },
    {
      id: 'qq-dbms-3',
      tenantId,
      quizId: 'quiz-dbms-norm',
      questionText: 'In SQL, which clause filters grouped rows after aggregate functions are computed?',
      explanation: 'WHERE filters rows prior to grouping, whereas HAVING filters groups produced by GROUP BY.',
      orderIndex: 3,
    },
    {
      id: 'qq-dbms-4',
      tenantId,
      quizId: 'quiz-dbms-norm',
      questionText: 'Which normal form requires that for every non-trivial dependency X -> Y, X is a superkey?',
      explanation: 'Boyce-Codd Normal Form (BCNF) strengthens 3NF by requiring every non-trivial determinant to be a superkey.',
      orderIndex: 4,
    },
    {
      id: 'qq-dbms-5',
      tenantId,
      quizId: 'quiz-dbms-norm',
      questionText: 'Which SQL join returns all rows from the left table and matched rows from the right table?',
      explanation: 'LEFT OUTER JOIN preserves unmatched rows from the left relation with NULLs for right columns.',
      orderIndex: 5,
    },

    // Quiz 3: Python
    {
      id: 'qq-py-1',
      tenantId,
      quizId: 'quiz-py-core',
      questionText: 'Which built-in Python collection is immutable after creation?',
      explanation: 'Tuples are immutable sequences, whereas lists, dicts, and sets can be mutated in place.',
      orderIndex: 1,
    },
    {
      id: 'qq-py-2',
      tenantId,
      quizId: 'quiz-py-core',
      questionText: 'What is the average-case lookup complexity of checking `key in my_dict` in Python?',
      explanation: 'Python dictionaries use open-addressing hash tables, yielding O(1) average lookup.',
      orderIndex: 2,
    },
    {
      id: 'qq-py-3',
      tenantId,
      quizId: 'quiz-py-core',
      questionText: 'Which keyword inside a Python function turns it into a lazy generator?',
      explanation: 'Using yield suspends execution state and produces items lazily one at a time.',
      orderIndex: 3,
    },
    {
      id: 'qq-py-4',
      tenantId,
      quizId: 'quiz-py-core',
      questionText: 'What does `[x * 2 for x in range(3)]` evaluate to?',
      explanation: 'range(3) yields 0, 1, 2, so doubling each produces [0, 2, 4].',
      orderIndex: 4,
    },

    // Quiz 4: Software Engineering
    {
      id: 'qq-se-1',
      tenantId,
      quizId: 'quiz-se-sdlc',
      questionText: 'Good modular software design aims for:',
      explanation: 'High cohesion keeps related responsibilities together while low coupling minimizes inter-module dependencies.',
      orderIndex: 1,
    },
    {
      id: 'qq-se-2',
      tenantId,
      quizId: 'quiz-se-sdlc',
      questionText: 'Which testing technique designs test cases strictly from specifications without viewing source code?',
      explanation: 'Black-box testing derives equivalence partitions and boundary tests from external specifications.',
      orderIndex: 2,
    },
    {
      id: 'qq-se-3',
      tenantId,
      quizId: 'quiz-se-sdlc',
      questionText: 'Regression testing is primarily executed to verify that:',
      explanation: 'Regression suites ensure new commits or bug fixes do not break previously working behavior.',
      orderIndex: 3,
    },
    {
      id: 'qq-se-4',
      tenantId,
      quizId: 'quiz-se-sdlc',
      questionText: 'Which diagram best models message sequence over time between collaborating objects?',
      explanation: 'UML Sequence Diagrams depict lifelines and time-ordered message exchanges.',
      orderIndex: 4,
    },
  ];

  const rawOptions: Array<[string, string, Array<[string, boolean]>]> = [
    ['quiz-dsa-trees', 'qq-dsa-1', [['Pre-order', false], ['In-order', true], ['Post-order', false], ['Level-order', false]]],
    ['quiz-dsa-trees', 'qq-dsa-2', [['O(1)', false], ['O(log n)', true], ['O(n)', false], ['O(n log n)', false]]],
    ['quiz-dsa-trees', 'qq-dsa-3', [['Stack', false], ['Queue', true], ['Hash Set only', false], ['Disjoint Set', false]]],
    ['quiz-dsa-trees', 'qq-dsa-4', [['2i', false], ['2i + 1', true], ['i / 2', false], ['2i - 1', false]]],
    ['quiz-dsa-trees', 'qq-dsa-5', [['Dijkstra’s algorithm', true], ['Kruskal’s algorithm', false], ['Floyd-Warshall only for unweighted', false], ['DFS topological sort', false]]],

    ['quiz-dbms-norm', 'qq-dbms-1', [['Transitive dependencies', false], ['Partial dependencies on a composite key', true], ['Multivalued dependencies', false], ['Foreign keys', false]]],
    ['quiz-dbms-norm', 'qq-dbms-2', [['Atomicity', false], ['Consistency', false], ['Isolation', false], ['Durability', true]]],
    ['quiz-dbms-norm', 'qq-dbms-3', [['WHERE', false], ['ORDER BY', false], ['HAVING', true], ['DISTINCT', false]]],
    ['quiz-dbms-norm', 'qq-dbms-4', [['1NF', false], ['2NF', false], ['3NF', false], ['BCNF', true]]],
    ['quiz-dbms-norm', 'qq-dbms-5', [['INNER JOIN', false], ['LEFT OUTER JOIN', true], ['RIGHT OUTER JOIN', false], ['CROSS JOIN', false]]],

    ['quiz-py-core', 'qq-py-1', [['list', false], ['dict', false], ['tuple', true], ['set', false]]],
    ['quiz-py-core', 'qq-py-2', [['O(1)', true], ['O(log n)', false], ['O(n)', false], ['O(n^2)', false]]],
    ['quiz-py-core', 'qq-py-3', [['return', false], ['yield', true], ['async', false], ['lambda', false]]],
    ['quiz-py-core', 'qq-py-4', [['[2, 4, 6]', false], ['[0, 2, 4]', true], ['[0, 1, 2]', false], ['[0, 2, 4, 6]', false]]],

    ['quiz-se-sdlc', 'qq-se-1', [['High coupling, low cohesion', false], ['High cohesion, low coupling', true], ['Maximum global state', false], ['Zero abstraction layers', false]]],
    ['quiz-se-sdlc', 'qq-se-2', [['White-box testing', false], ['Black-box testing', true], ['Mutation testing', false], ['Static profiling', false]]],
    ['quiz-se-sdlc', 'qq-se-3', [['UI colors match brand guidelines', false], ['Recent changes did not break existing features', true], ['Source files compile faster', false], ['Hardware meets thermal limits', false]]],
    ['quiz-se-sdlc', 'qq-se-4', [['Sequence diagram', true], ['Deployment diagram', false], ['ER diagram', false], ['Package diagram', false]]],
  ];

  const quizOptions: DbQuizOption[] = [];
  for (const [quizId, questionId, opts] of rawOptions) {
    opts.forEach(([optionText, isCorrect], idx) => {
      quizOptions.push({
        id: `${questionId}-opt-${idx + 1}`,
        quizId,
        questionId,
        optionText,
        isCorrect,
        orderIndex: idx + 1,
      });
    });
  }

  const quizAttempts: DbQuizAttempt[] = [
    {
      id: 'qatt-seed-1',
      tenantId,
      studentId: elenaId,
      quizId: 'quiz-dsa-trees',
      quizTitle: 'Trees, Graphs & Asymptotic Analysis',
      category: 'Data Structures',
      totalQuestions: 5,
      correctAnswers: 4,
      incorrectAnswers: 1,
      unansweredCount: 0,
      scorePercent: 80,
      performanceStatus: 'Strong',
      startedAt: yesterday,
      submittedAt: yesterday,
    },
  ];

  const quizResponses: DbQuizResponse[] = [
    { id: 'qres-seed-1', tenantId, studentId: elenaId, attemptId: 'qatt-seed-1', questionId: 'qq-dsa-1', selectedOptionId: 'qq-dsa-1-opt-2', isCorrect: true },
    { id: 'qres-seed-2', tenantId, studentId: elenaId, attemptId: 'qatt-seed-1', questionId: 'qq-dsa-2', selectedOptionId: 'qq-dsa-2-opt-2', isCorrect: true },
    { id: 'qres-seed-3', tenantId, studentId: elenaId, attemptId: 'qatt-seed-1', questionId: 'qq-dsa-3', selectedOptionId: 'qq-dsa-3-opt-2', isCorrect: true },
    { id: 'qres-seed-4', tenantId, studentId: elenaId, attemptId: 'qatt-seed-1', questionId: 'qq-dsa-4', selectedOptionId: 'qq-dsa-4-opt-1', isCorrect: false },
    { id: 'qres-seed-5', tenantId, studentId: elenaId, attemptId: 'qatt-seed-1', questionId: 'qq-dsa-5', selectedOptionId: 'qq-dsa-5-opt-1', isCorrect: true },
  ];

  /* ---------------- Flashcards ---------------- */
  const flashcardDecks: DbFlashcardDeck[] = [
    {
      id: 'deck-elena-dbms',
      tenantId,
      studentId: elenaId,
      title: 'DBMS & SQL Foundations',
      subject: 'Database Management Systems',
      description: 'Core relational keys, indexing, normalization, and transaction isolation.',
      isTemplate: false,
      createdAt: yesterday,
      updatedAt: yesterday,
    },
    {
      id: 'deck-elena-dsa',
      tenantId,
      studentId: elenaId,
      title: 'DSA Complexity & Patterns',
      subject: 'Data Structures and Algorithms',
      description: 'Essential recurrence relations, tree invariants, and graph trade-offs.',
      isTemplate: false,
      createdAt: yesterday,
      updatedAt: yesterday,
    },
    {
      id: 'deck-tpl-os',
      tenantId,
      studentId: 'system-template',
      title: 'Computer Fundamentals & OS Core',
      subject: 'Computer Fundamentals',
      description: 'Instructor-curated deck on memory hierarchy, paging, and CPU scheduling.',
      isTemplate: true,
      createdAt: yesterday,
      updatedAt: yesterday,
    },
  ];

  const flashcards: DbFlashcard[] = [
    {
      id: 'fc-1',
      tenantId,
      studentId: elenaId,
      deckId: 'deck-elena-dbms',
      title: 'BCNF vs 3NF',
      subject: 'DBMS',
      topic: 'Normalization',
      frontQuestion: 'How does Boyce-Codd Normal Form (BCNF) differ from 3NF?',
      backAnswer: '3NF allows X -> A when A is a prime attribute. BCNF strictly requires X to be a superkey for every non-trivial dependency X -> A.',
      easeLevel: 'easy',
      intervalDays: 7,
      repetitions: 2,
      nextReviewAt: fiveDaysAhead,
      lastReviewedAt: yesterday,
      createdAt: yesterday,
      updatedAt: yesterday,
    },
    {
      id: 'fc-2',
      tenantId,
      studentId: elenaId,
      deckId: 'deck-elena-dbms',
      title: 'Phantom Read Anomaly',
      subject: 'DBMS',
      topic: 'Transactions & Isolation',
      frontQuestion: 'What is a phantom read in concurrent SQL transactions?',
      backAnswer: 'When a transaction re-executes a range query and observes new rows inserted or deleted by another committed transaction.',
      easeLevel: 'difficult',
      intervalDays: 1,
      repetitions: 1,
      nextReviewAt: now,
      lastReviewedAt: yesterday,
      createdAt: yesterday,
      updatedAt: yesterday,
    },
    {
      id: 'fc-3',
      tenantId,
      studentId: elenaId,
      deckId: 'deck-elena-dbms',
      title: 'B+ Tree Advantage',
      subject: 'DBMS',
      topic: 'Indexing',
      frontQuestion: 'Why do relational databases use B+ trees instead of standard B-trees for table indexes?',
      backAnswer: 'Internal nodes store only keys (higher fan-out, shallower height) and leaf nodes form a linked list for fast range scans.',
      easeLevel: 'medium',
      intervalDays: 3,
      repetitions: 1,
      nextReviewAt: twoDaysAhead,
      lastReviewedAt: yesterday,
      createdAt: yesterday,
      updatedAt: yesterday,
    },
    {
      id: 'fc-4',
      tenantId,
      studentId: elenaId,
      deckId: 'deck-elena-dsa',
      title: 'QuickSort Worst Case',
      subject: 'Data Structures and Algorithms',
      topic: 'Sorting',
      frontQuestion: 'When does QuickSort degrade to O(n^2) and how is it prevented?',
      backAnswer: 'When pivots consistently split into 0 and n-1 elements (e.g., already sorted input with naive pivot). Prevented using randomized or median-of-three pivots.',
      easeLevel: 'new',
      intervalDays: 0,
      repetitions: 0,
      nextReviewAt: now,
      lastReviewedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fc-5',
      tenantId,
      studentId: elenaId,
      deckId: 'deck-elena-dsa',
      title: 'Topological Sort Precondition',
      subject: 'Data Structures and Algorithms',
      topic: 'Graphs',
      frontQuestion: 'For which class of graphs does a topological ordering exist?',
      backAnswer: 'Only Directed Acyclic Graphs (DAGs). Any directed cycle prevents linear ordering.',
      easeLevel: 'new',
      intervalDays: 0,
      repetitions: 0,
      nextReviewAt: now,
      lastReviewedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'fc-tpl-1',
      tenantId,
      studentId: 'system-template',
      deckId: 'deck-tpl-os',
      title: 'Virtual Memory Page Fault',
      subject: 'Computer Fundamentals',
      topic: 'Memory Management',
      frontQuestion: 'What happens when a process accesses a virtual address whose page table entry is marked invalid?',
      backAnswer: 'The MMU raises a page fault trap to the OS, which locates the page on disk, loads it into a free frame, updates the page table, and restarts the instruction.',
      easeLevel: 'new',
      intervalDays: 0,
      repetitions: 0,
      nextReviewAt: now,
      lastReviewedAt: null,
      createdAt: yesterday,
      updatedAt: yesterday,
    },
    {
      id: 'fc-tpl-2',
      tenantId,
      studentId: 'system-template',
      deckId: 'deck-tpl-os',
      title: 'CPU Cache Locality',
      subject: 'Computer Fundamentals',
      topic: 'Architecture',
      frontQuestion: 'Distinguish between temporal locality and spatial locality.',
      backAnswer: 'Temporal locality means recently accessed data is likely accessed again soon; spatial locality means addresses near a recently accessed address are likely accessed soon.',
      easeLevel: 'new',
      intervalDays: 0,
      repetitions: 0,
      nextReviewAt: now,
      lastReviewedAt: null,
      createdAt: yesterday,
      updatedAt: yesterday,
    },
  ];

  const flashcardReviews: DbFlashcardReview[] = [
    {
      id: 'fcr-seed-1',
      tenantId,
      studentId: elenaId,
      cardId: 'fc-1',
      deckId: 'deck-elena-dbms',
      rating: 'easy',
      scheduledDays: 7,
      reviewedAt: yesterday,
      nextReviewAt: fiveDaysAhead,
    },
    {
      id: 'fcr-seed-2',
      tenantId,
      studentId: elenaId,
      cardId: 'fc-2',
      deckId: 'deck-elena-dbms',
      rating: 'difficult',
      scheduledDays: 1,
      reviewedAt: yesterday,
      nextReviewAt: now,
    },
  ];

  /* ---------------- Practice Arena ---------------- */
  const practiceCategories: DbPracticeCategory[] = [
    { id: 'cat-python', tenantId, name: 'Python', slug: 'python', kind: 'programming', description: 'Functions, data structures, generators, and algorithmic scripting.' },
    { id: 'cat-java', tenantId, name: 'Java', slug: 'java', kind: 'programming', description: 'OOP design, collections framework, and stream processing.' },
    { id: 'cat-c', tenantId, name: 'C', slug: 'c', kind: 'programming', description: 'Pointers, arrays, memory layout, and low-level algorithms.' },
    { id: 'cat-dsa', tenantId, name: 'Data Structures and Algorithms', slug: 'dsa', kind: 'hybrid', description: 'Arrays, linked lists, trees, graphs, and complexity analysis.' },
    { id: 'cat-dbms', tenantId, name: 'DBMS', slug: 'dbms', kind: 'theory', description: 'SQL queries, normalization, transactions, and indexing concepts.' },
    { id: 'cat-se', tenantId, name: 'Software Engineering', slug: 'software-engineering', kind: 'theory', description: 'Architecture, testing strategies, SDLC, and design patterns.' },
    { id: 'cat-html-css', tenantId, name: 'HTML and CSS', slug: 'html-css', kind: 'programming', description: 'Semantic markup, Flexbox, Grid, and responsive layouts.' },
    { id: 'cat-cf', tenantId, name: 'Computer Fundamentals', slug: 'computer-fundamentals', kind: 'theory', description: 'Binary representation, CPU architecture, OS, and networking.' },
  ];

  const practiceQuestions: DbPracticeQuestion[] = [
    {
      id: 'pq-py-1',
      tenantId,
      categoryId: 'cat-python',
      categoryName: 'Python',
      exerciseType: 'programming',
      difficulty: 'Beginner',
      title: 'Two-Sum Index Finder',
      description: 'Given a list of integers nums and an integer target, return the 0-based indices of the two distinct elements whose sum equals target in O(n) average time.',
      inputFormat: 'Line 1: space-separated integers. Line 2: integer target.',
      expectedOutput: 'Two space-separated 0-based indices (i j) where nums[i] + nums[j] == target.',
      sampleInput: '2 7 11 15\n9',
      sampleOutput: '0 1',
      explanation: 'Maintain a hash map mapping seen value -> index. For each x at index i, check if (target - x) already exists in the map.',
      starterCode: 'def two_sum(nums, target):\n    seen = {}\n    # Write your O(n) lookup implementation\n    pass\n',
      evaluationCriteria: ['Uses dictionary/hash map lookup', 'Checks complement target - x', 'Returns distinct index pair'],
      keywords: ['seen', 'dict', 'target', 'enumerate', 'return'],
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'pq-java-1',
      tenantId,
      categoryId: 'cat-java',
      categoryName: 'Java',
      exerciseType: 'programming',
      difficulty: 'Intermediate',
      title: 'Balanced Parentheses Validator',
      description: 'Write a Java method isValid(String s) that returns true if every opening bracket (, {, [ is closed in the correct nested order.',
      inputFormat: 'Single string s consisting of bracket characters.',
      expectedOutput: 'true or false',
      sampleInput: '{[()]}',
      sampleOutput: 'true',
      explanation: 'Push opening brackets onto a Deque/Stack. For closing brackets, verify the stack is non-empty and the popped bracket matches.',
      starterCode: 'import java.util.*;\n\npublic class Solution {\n    public static boolean isValid(String s) {\n        // Use ArrayDeque<Character> as a stack\n        return false;\n    }\n}\n',
      evaluationCriteria: ['Uses Stack or ArrayDeque', 'Matches opening and closing pairs', 'Checks empty stack before returning true'],
      keywords: ['stack', 'arraydeque', 'push', 'pop', 'isempty'],
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'pq-c-1',
      tenantId,
      categoryId: 'cat-c',
      categoryName: 'C',
      exerciseType: 'programming',
      difficulty: 'Intermediate',
      title: 'In-Place Array Reversal via Pointers',
      description: 'Implement a C function void reverseArray(int *arr, int n) using two pointers (left and right) without allocating an auxiliary array.',
      inputFormat: 'Integer n followed by n integers.',
      expectedOutput: 'Reversed sequence printed on one line separated by spaces.',
      sampleInput: '5\n10 20 30 40 50',
      sampleOutput: '50 40 30 20 10',
      explanation: 'Initialize left = arr and right = arr + n - 1, swap *left and *right while left < right, advancing inward.',
      starterCode: '#include <stdio.h>\n\nvoid reverseArray(int *arr, int n) {\n    // Swap elements in-place using pointer arithmetic\n}\n',
      evaluationCriteria: ['Uses two pointers', 'Swaps via temporary variable', 'Operates in O(1) extra space'],
      keywords: ['left', 'right', 'while', 'temp'],
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'pq-dsa-1',
      tenantId,
      categoryId: 'cat-dsa',
      categoryName: 'Data Structures and Algorithms',
      exerciseType: 'programming',
      difficulty: 'Advanced',
      title: 'Lowest Common Ancestor in a Binary Tree',
      description: 'Given the root of a binary tree and two distinct nodes p and q, return their lowest common ancestor (LCA) node.',
      inputFormat: 'Level-order tree representation and node values p, q.',
      expectedOutput: 'Value of the lowest common ancestor node.',
      sampleInput: 'root=[3,5,1,6,2,0,8], p=5, q=1',
      sampleOutput: '3',
      explanation: 'Recursively search left and right subtrees. If both return non-null, current root is the LCA; otherwise propagate the non-null branch.',
      starterCode: 'class TreeNode:\n    def __init__(self, val=0, left=None, right=None):\n        self.val = val\n        self.left = left\n        self.right = right\n\ndef lowest_common_ancestor(root, p, q):\n    # Post-order recursion\n    pass\n',
      evaluationCriteria: ['Handles base case root is None or matches p/q', 'Recurses left and right', 'Returns root when both sides non-null'],
      keywords: ['root', 'left', 'right', 'return'],
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'pq-dbms-1',
      tenantId,
      categoryId: 'cat-dbms',
      categoryName: 'DBMS',
      exerciseType: 'theory',
      difficulty: 'Beginner',
      title: 'Explain ACID Properties with Real Transaction Example',
      description: 'Explain Atomicity, Consistency, Isolation, and Durability in database transactions using a bank transfer between Account A and Account B.',
      inputFormat: 'Structured written explanation covering all four properties.',
      expectedOutput: 'Clear definition and concrete behavior for Atomicity, Consistency, Isolation, and Durability.',
      sampleInput: 'Transfer $200 from Account A to Account B',
      sampleOutput: 'All-or-nothing debit/credit (Atomicity), total balance invariant (Consistency), concurrent isolation (Isolation), WAL persistence (Durability).',
      explanation: 'Strong answers explicitly connect each ACID letter to rollback/commit behavior, constraints, concurrency locks/MVCC, and crash recovery.',
      starterCode: '',
      evaluationCriteria: [
        'Atomicity: all-or-nothing execution and rollback on failure',
        'Consistency: database invariants and constraints preserved',
        'Isolation: concurrent transactions do not corrupt intermediate state',
        'Durability: committed changes persist after crash or power loss',
      ],
      keywords: ['atomicity', 'consistency', 'isolation', 'durability', 'rollback', 'commit', 'concurrent', 'persist'],
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'pq-se-1',
      tenantId,
      categoryId: 'cat-se',
      categoryName: 'Software Engineering',
      exerciseType: 'theory',
      difficulty: 'Intermediate',
      title: 'Compare High Cohesion vs. Low Coupling in Modular Architecture',
      description: 'Define cohesion and coupling, explain why engineers strive for high cohesion and low coupling, and give one concrete refactoring example.',
      inputFormat: 'Written architectural answer.',
      expectedOutput: 'Definitions of cohesion and coupling, maintainability benefits, and an example.',
      sampleInput: 'N/A (Theoretical question)',
      sampleOutput: 'Cohesion measures intra-module focus; coupling measures inter-module dependency.',
      explanation: 'High cohesion makes modules easy to test and understand; low coupling limits ripple effects when modifying code.',
      starterCode: '',
      evaluationCriteria: [
        'Defines cohesion as focus of responsibilities inside a module',
        'Defines coupling as dependency strength between modules',
        'Explains testability, maintainability, or reduced blast radius',
        'Provides a concrete module separation or interface example',
      ],
      keywords: ['cohesion', 'coupling', 'module', 'dependency', 'interface', 'maintain', 'test'],
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'pq-html-1',
      tenantId,
      categoryId: 'cat-html-css',
      categoryName: 'HTML and CSS',
      exerciseType: 'programming',
      difficulty: 'Beginner',
      title: 'Responsive Three-Card CSS Grid Layout',
      description: 'Write semantic HTML and CSS Grid rules for a responsive 3-column card grid that stacks to 1 column below 640px and uses a 16px gap.',
      inputFormat: 'HTML structure + CSS rules.',
      expectedOutput: 'Responsive CSS Grid with grid-template-columns and media query.',
      sampleInput: '<section class="card-grid">...</section>',
      sampleOutput: '3 columns on desktop, 1 column on mobile with 16px gap.',
      explanation: 'Use display: grid; gap: 16px; grid-template-columns: repeat(3, 1fr); with a @media (max-width: 640px) rule.',
      starterCode: '<section class="card-grid">\n  <article class="card">Card 1</article>\n  <article class="card">Card 2</article>\n  <article class="card">Card 3</article>\n</section>\n<style>\n.card-grid {\n  /* Define grid layout */\n}\n</style>\n',
      evaluationCriteria: ['Uses display: grid', 'Configures repeat(3, ...) or auto-fit', 'Includes responsive breakpoint'],
      keywords: ['grid', 'gap', 'repeat', 'media'],
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'pq-cf-1',
      tenantId,
      categoryId: 'cat-cf',
      categoryName: 'Computer Fundamentals',
      exerciseType: 'theory',
      difficulty: 'Beginner',
      title: 'Process vs. Thread and Context Switching Cost',
      description: 'Explain the structural differences between an OS process and a thread, including address space sharing and why thread context switches are faster.',
      inputFormat: 'Structured written explanation.',
      expectedOutput: 'Comparison of memory isolation, shared heap/code, private stack/registers, and context-switch overhead.',
      sampleInput: 'N/A (Theoretical question)',
      sampleOutput: 'Processes own isolated virtual address spaces; threads share heap/code within a process and keep separate stacks/registers.',
      explanation: 'Switching processes requires TLB/page-table updates, whereas switching threads within the same process preserves virtual memory mappings.',
      starterCode: '',
      evaluationCriteria: [
        'Explains isolated virtual address space for processes',
        'Explains shared heap/memory and private stack/registers for threads',
        'Explains lower context switching overhead (no page table/TLB flush)',
      ],
      keywords: ['process', 'thread', 'address space', 'stack', 'heap', 'context switch', 'shared', 'memory'],
      createdBy: 'admin-root',
      createdAt: now,
    },
  ];

  const practiceSubmissions: DbPracticeSubmission[] = [
    {
      id: 'psub-seed-1',
      tenantId,
      studentId: elenaId,
      questionId: 'pq-dbms-1',
      exerciseType: 'theory',
      submittedCodeOrText:
        'Atomicity ensures the debit and credit either both commit or both rollback. Consistency preserves total funds invariant across accounts. Isolation prevents concurrent transfers from reading uncommitted balances, and durability ensures committed writes persist in storage logs.',
      submissionMode: 'criteria-check',
      submittedAt: yesterday,
    },
  ];

  const practiceResults: DbPracticeResult[] = [
    {
      id: 'pres-seed-1',
      tenantId,
      studentId: elenaId,
      submissionId: 'psub-seed-1',
      questionId: 'pq-dbms-1',
      status: 'Completed',
      scorePercent: 100,
      matchedCriteria: [
        'Atomicity: all-or-nothing execution and rollback on failure',
        'Consistency: database invariants and constraints preserved',
        'Isolation: concurrent transactions do not corrupt intermediate state',
        'Durability: committed changes persist after crash or power loss',
      ],
      missingCriteria: [],
      feedback: 'All 4 rubric criteria addressed clearly with concrete commit/rollback semantics.',
      evaluatedBy: 'criteria-engine',
      evaluatedAt: yesterday,
    },
  ];

  /* ---------------- Mock Test Centre ---------------- */
  const mockTests: DbMockTest[] = [
    {
      id: 'mock-dsa-midterm',
      tenantId,
      title: 'DSA Comprehensive Mock Exam',
      description: 'Timed examination covering trees, asymptotic bounds, hashing, and graph algorithms with negative marking enabled.',
      category: 'Data Structures',
      durationMinutes: 20,
      marksPerQuestion: 4,
      totalMarks: 20,
      passingPercentage: 60,
      negativeMarkingEnabled: true,
      negativeMarksPerWrong: 1,
      allowRetake: true,
      isPublished: true,
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'mock-dbms-finals',
      tenantId,
      title: 'DBMS & SQL Certification Mock',
      description: 'Full-length evaluation on relational design, BCNF, indexing, and concurrency control.',
      category: 'DBMS',
      durationMinutes: 15,
      marksPerQuestion: 2,
      totalMarks: 10,
      passingPercentage: 60,
      negativeMarkingEnabled: false,
      negativeMarksPerWrong: 0,
      allowRetake: true,
      isPublished: true,
      createdBy: 'admin-root',
      createdAt: now,
    },
    {
      id: 'mock-se-core',
      tenantId,
      title: 'Software Engineering & CS Fundamentals Test',
      description: 'Timed assessment on architecture, testing methodologies, OS scheduling, and networking.',
      category: 'Software Engineering',
      durationMinutes: 15,
      marksPerQuestion: 2,
      totalMarks: 10,
      passingPercentage: 50,
      negativeMarkingEnabled: false,
      negativeMarksPerWrong: 0,
      allowRetake: true,
      isPublished: true,
      createdBy: 'admin-root',
      createdAt: now,
    },
  ];

  const mockTestQuestions: DbMockTestQuestion[] = [
    // Mock 1: DSA (5 x 4 = 20 marks, -1 negative)
    { id: 'mtq-dsa-1', tenantId, testId: 'mock-dsa-midterm', questionText: 'What is the tightest upper bound for Merge Sort in the worst case?', explanation: 'Merge Sort always splits the array in half and merges in linear time: T(n) = 2T(n/2) + O(n) = O(n log n).', orderIndex: 1 },
    { id: 'mtq-dsa-2', tenantId, testId: 'mock-dsa-midterm', questionText: 'Which collision resolution method stores colliding items directly inside the hash table array?', explanation: 'Open addressing probes subsequent slots inside the backing array instead of using external linked buckets.', orderIndex: 2 },
    { id: 'mtq-dsa-3', tenantId, testId: 'mock-dsa-midterm', questionText: 'How many edges does any tree with V vertices contain?', explanation: 'A connected acyclic graph (tree) on V vertices always has exactly V - 1 edges.', orderIndex: 3 },
    { id: 'mtq-dsa-4', tenantId, testId: 'mock-dsa-midterm', questionText: 'Which graph algorithm uses a Disjoint Set (Union-Find) data structure to avoid cycles?', explanation: 'Kruskal’s MST algorithm sorts edges by weight and uses Union-Find to skip cycle-forming edges.', orderIndex: 4 },
    { id: 'mtq-dsa-5', tenantId, testId: 'mock-dsa-midterm', questionText: 'What is the amortized time complexity of pushing an element onto a dynamically resizing array?', explanation: 'Doubling capacity upon overflow spreads O(n) copy cost across n pushes, giving O(1) amortized time.', orderIndex: 5 },

    // Mock 2: DBMS (5 x 2 = 10 marks)
    { id: 'mtq-dbms-1', tenantId, testId: 'mock-dbms-finals', questionText: 'Which isolation level prevents dirty reads, non-repeatable reads, and phantom reads?', explanation: 'Serializable guarantees equivalence to a serial execution order, eliminating all three anomalies.', orderIndex: 1 },
    { id: 'mtq-dbms-2', tenantId, testId: 'mock-dbms-finals', questionText: 'A foreign key in table B must match either NULL or a value in the referenced:', explanation: 'Referential integrity requires foreign key values to match an existing candidate/primary key in the parent table.', orderIndex: 2 },
    { id: 'mtq-dbms-3', tenantId, testId: 'mock-dbms-finals', questionText: 'Which SQL command removes a table definition and all its data permanently?', explanation: 'DROP TABLE deletes both rows and schema metadata, unlike DELETE or TRUNCATE.', orderIndex: 3 },
    { id: 'mtq-dbms-4', tenantId, testId: 'mock-dbms-finals', questionText: 'In two-phase locking (2PL), what characterizes the shrinking phase?', explanation: 'During the shrinking phase, a transaction may only release locks and cannot acquire any new locks.', orderIndex: 4 },
    { id: 'mtq-dbms-5', tenantId, testId: 'mock-dbms-finals', questionText: 'Which relational algebra operator selects specific columns from a relation?', explanation: 'Projection (π) picks a subset of attributes/columns, whereas Selection (σ) filters rows.', orderIndex: 5 },

    // Mock 3: SE & CS (5 x 2 = 10 marks)
    { id: 'mtq-se-1', tenantId, testId: 'mock-se-core', questionText: 'Which HTTP status code indicates that authentication is required or has failed?', explanation: '401 Unauthorized indicates missing or invalid authentication credentials.', orderIndex: 1 },
    { id: 'mtq-se-2', tenantId, testId: 'mock-se-core', questionText: 'In software testing, unit tests focus primarily on:', explanation: 'Unit tests verify individual functions, classes, or small modules in isolation.', orderIndex: 2 },
    { id: 'mtq-se-3', tenantId, testId: 'mock-se-core', questionText: 'Which OS scheduling algorithm can cause starvation for long CPU-burst processes?', explanation: 'Shortest Job First (SJF) continually prioritizes short jobs, potentially starving long processes.', orderIndex: 3 },
    { id: 'mtq-se-4', tenantId, testId: 'mock-se-core', questionText: 'Which OSI layer is responsible for logical IP addressing and packet routing?', explanation: 'Layer 3 (Network Layer) handles IP addressing and routing across networks.', orderIndex: 4 },
    { id: 'mtq-se-5', tenantId, testId: 'mock-se-core', questionText: 'In version control, what is the purpose of an atomic commit?', explanation: 'An atomic commit groups one cohesive logical change so code stays buildable and easy to bisect or revert.', orderIndex: 5 },
  ];

  const rawMockOptions: Array<[string, string, Array<[string, boolean]>]> = [
    ['mock-dsa-midterm', 'mtq-dsa-1', [['O(n)', false], ['O(n log n)', true], ['O(n^2)', false], ['O(log n)', false]]],
    ['mock-dsa-midterm', 'mtq-dsa-2', [['Separate chaining', false], ['Open addressing', true], ['AVL balancing', false], ['Bloom filtering', false]]],
    ['mock-dsa-midterm', 'mtq-dsa-3', [['V', false], ['V - 1', true], ['V + 1', false], ['2V', false]]],
    ['mock-dsa-midterm', 'mtq-dsa-4', [['Bellman-Ford', false], ['Kruskal’s algorithm', true], ['Floyd-Warshall', false], ['BFS', false]]],
    ['mock-dsa-midterm', 'mtq-dsa-5', [['O(1) amortized', true], ['O(log n) amortized', false], ['O(n) amortized', false], ['O(n^2) amortized', false]]],

    ['mock-dbms-finals', 'mtq-dbms-1', [['Read Uncommitted', false], ['Read Committed', false], ['Repeatable Read', false], ['Serializable', true]]],
    ['mock-dbms-finals', 'mtq-dbms-2', [['Parent primary/unique key', true], ['Unindexed comment field', false], ['View alias', false], ['Trigger body', false]]],
    ['mock-dbms-finals', 'mtq-dbms-3', [['DELETE', false], ['TRUNCATE', false], ['DROP TABLE', true], ['ALTER TABLE', false]]],
    ['mock-dbms-finals', 'mtq-dbms-4', [['Acquires shared locks only', false], ['Releases locks and acquires none', true], ['Drops indices', false], ['Replays redo log', false]]],
    ['mock-dbms-finals', 'mtq-dbms-5', [['Selection (sigma)', false], ['Projection (pi)', true], ['Cartesian Product', false], ['Union', false]]],

    ['mock-se-core', 'mtq-se-1', [['200', false], ['301', false], ['401', true], ['503', false]]],
    ['mock-se-core', 'mtq-se-2', [['Isolated functions or modules', true], ['Full production DNS failover', false], ['Hardware burn-in', false], ['User acceptance sign-off only', false]]],
    ['mock-se-core', 'mtq-se-3', [['Round Robin', false], ['FCFS', false], ['Shortest Job First (SJF)', true], ['FIFO', false]]],
    ['mock-se-core', 'mtq-se-4', [['Physical Layer', false], ['Data Link Layer', false], ['Network Layer', true], ['Session Layer', false]]],
    ['mock-se-core', 'mtq-se-5', [['To group one cohesive logical change', true], ['To bypass code review', false], ['To disable backups', false], ['To store binary secrets', false]]],
  ];

  const mockTestOptions: DbMockTestOption[] = [];
  for (const [testId, questionId, opts] of rawMockOptions) {
    opts.forEach(([optionText, isCorrect], idx) => {
      mockTestOptions.push({
        id: `${questionId}-opt-${idx + 1}`,
        testId,
        questionId,
        optionText,
        isCorrect,
        orderIndex: idx + 1,
      });
    });
  }

  const mockTestAttempts: DbMockTestAttempt[] = [
    {
      id: 'mtatt-seed-1',
      tenantId,
      studentId: elenaId,
      testId: 'mock-dbms-finals',
      testTitle: 'DBMS & SQL Certification Mock',
      category: 'DBMS',
      status: 'submitted',
      startedAt: yesterday,
      expiresAt: yesterday,
      submittedAt: yesterday,
      timeTakenSeconds: 412,
      totalQuestions: 5,
      correctAnswers: 4,
      incorrectAnswers: 1,
      unansweredCount: 0,
      obtainedMarks: 8,
      totalMarks: 10,
      percentage: 80,
      passed: true,
      passingPercentage: 60,
      negativeMarkingEnabled: false,
      negativeMarksPerWrong: 0,
      marksPerQuestion: 2,
      allowRetake: true,
    },
  ];

  const mockTestResponses: DbMockTestResponse[] = [
    { id: 'mtres-seed-1', tenantId, studentId: elenaId, attemptId: 'mtatt-seed-1', questionId: 'mtq-dbms-1', selectedOptionId: 'mtq-dbms-1-opt-4', markedForReview: false, isCorrect: true, marksAwarded: 2, updatedAt: yesterday },
    { id: 'mtres-seed-2', tenantId, studentId: elenaId, attemptId: 'mtatt-seed-1', questionId: 'mtq-dbms-2', selectedOptionId: 'mtq-dbms-2-opt-1', markedForReview: false, isCorrect: true, marksAwarded: 2, updatedAt: yesterday },
    { id: 'mtres-seed-3', tenantId, studentId: elenaId, attemptId: 'mtatt-seed-1', questionId: 'mtq-dbms-3', selectedOptionId: 'mtq-dbms-3-opt-3', markedForReview: false, isCorrect: true, marksAwarded: 2, updatedAt: yesterday },
    { id: 'mtres-seed-4', tenantId, studentId: elenaId, attemptId: 'mtatt-seed-1', questionId: 'mtq-dbms-4', selectedOptionId: 'mtq-dbms-4-opt-2', markedForReview: false, isCorrect: true, marksAwarded: 2, updatedAt: yesterday },
    { id: 'mtres-seed-5', tenantId, studentId: elenaId, attemptId: 'mtatt-seed-1', questionId: 'mtq-dbms-5', selectedOptionId: 'mtq-dbms-5-opt-1', markedForReview: false, isCorrect: false, marksAwarded: 0, updatedAt: yesterday },
  ];

  return {
    quizzes,
    quizQuestions,
    quizOptions,
    quizAttempts,
    quizResponses,
    flashcardDecks,
    flashcards,
    flashcardReviews,
    practiceCategories,
    practiceQuestions,
    practiceSubmissions,
    practiceResults,
    mockTests,
    mockTestQuestions,
    mockTestOptions,
    mockTestAttempts,
    mockTestResponses,
  };
}
