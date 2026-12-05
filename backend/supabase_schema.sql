-- Supabase PostgreSQL Schema & Row-Level Security (RLS) for EduMate AI / ClassMind AI
-- Tables: teachers, subjects, lessons, lesson_levels, questions, students, lesson_progress, attempts

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. teachers
CREATE TABLE IF NOT EXISTS public.teachers (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  department TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. subjects (with teacher_id, student_group, optional engineering semester, and unique 6-char join code)
CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  student_group TEXT NOT NULL CHECK (
    student_group IN (
      'Class 1','Class 2','Class 3','Class 4','Class 5','Class 6',
      'Class 7','Class 8','Class 9','Class 10','Class 11','Class 12','Engineering'
    )
  ),
  engineering_branch TEXT,
  semester TEXT CHECK (semester IS NULL OR semester IN ('Sem 1','Sem 2','Sem 3','Sem 4','Sem 5','Sem 6','Sem 7','Sem 8')),
  join_code CHAR(6) NOT NULL UNIQUE CHECK (join_code ~ '^[A-Z0-9]{6}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. lessons (one lesson = one topic inside a subject)
CREATE TABLE IF NOT EXISTS public.lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  student_group TEXT NOT NULL,
  semester TEXT,
  topic_name TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. lesson_levels (Beginner, Intermediate, Advanced explanation per lesson)
CREATE TABLE IF NOT EXISTS public.lesson_levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  level TEXT NOT NULL CHECK (level IN ('Beginner', 'Intermediate', 'Advanced')),
  explanation TEXT NOT NULL,
  UNIQUE (lesson_id, level)
);

-- 5. questions (scoped to lesson_level_id, 4 options A-D, correct answer, explanations)
CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  lesson_level_id UUID NOT NULL REFERENCES public.lesson_levels(id) ON DELETE CASCADE,
  order_index INT NOT NULL,
  question_text TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_option CHAR(1) NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
  correct_explanation TEXT NOT NULL,
  wrong_reasons JSONB NOT NULL
);

-- 6. students (remembers joined subjects and chosen level per subject)
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  joined_subject_ids UUID[] NOT NULL DEFAULT '{}',
  subject_levels JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. lesson_progress (read status per student, lesson, and level)
CREATE TABLE IF NOT EXISTS public.lesson_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  level TEXT NOT NULL CHECK (level IN ('Beginner', 'Intermediate', 'Advanced')),
  has_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  UNIQUE (student_id, lesson_id, level)
);

-- 8. attempts (student scores, chosen level, ability, and per-question answers)
CREATE TABLE IF NOT EXISTS public.attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('Beginner', 'Intermediate', 'Advanced')),
  score INT NOT NULL,
  total_questions INT NOT NULL,
  percentage INT NOT NULL,
  ability_level TEXT NOT NULL CHECK (ability_level IN ('Weak', 'Average', 'Strong')),
  answers JSONB NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable Row-Level Security
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "teachers_own_profile" ON public.teachers
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "teachers_manage_own_subjects" ON public.subjects
  FOR ALL USING (auth.uid() = teacher_id) WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "students_read_joined_subjects" ON public.subjects
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.students st
      WHERE st.id = auth.uid() AND public.subjects.id = ANY(st.joined_subject_ids)
    )
  );

CREATE POLICY "teachers_manage_own_lessons" ON public.lessons
  FOR ALL USING (auth.uid() = teacher_id) WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "students_read_published_joined_lessons" ON public.lessons
  FOR SELECT USING (
    is_published = TRUE AND EXISTS (
      SELECT 1 FROM public.students st
      WHERE st.id = auth.uid() AND public.lessons.subject_id = ANY(st.joined_subject_ids)
    )
  );

CREATE POLICY "teachers_manage_own_lesson_levels" ON public.lesson_levels
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.lessons l
      WHERE l.id = public.lesson_levels.lesson_id AND l.teacher_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.lessons l
      WHERE l.id = public.lesson_levels.lesson_id AND l.teacher_id = auth.uid()
    )
  );

CREATE POLICY "students_read_joined_lesson_levels" ON public.lesson_levels
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.lessons l
      JOIN public.students st ON st.id = auth.uid()
      WHERE l.id = public.lesson_levels.lesson_id
        AND l.is_published = TRUE
        AND l.subject_id = ANY(st.joined_subject_ids)
    )
  );

CREATE POLICY "teachers_manage_own_questions" ON public.questions
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.lessons l
      WHERE l.id = public.questions.lesson_id AND l.teacher_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.lessons l
      WHERE l.id = public.questions.lesson_id AND l.teacher_id = auth.uid()
    )
  );

CREATE POLICY "students_own_profile" ON public.students
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "students_manage_own_progress" ON public.lesson_progress
  FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);

CREATE POLICY "students_read_own_attempts" ON public.attempts
  FOR SELECT USING (auth.uid() = student_id);

CREATE POLICY "students_write_own_attempts" ON public.attempts
  FOR INSERT WITH CHECK (auth.uid() = student_id);

CREATE POLICY "teachers_read_attempts_for_own_subjects" ON public.attempts
  FOR SELECT USING (auth.uid() = teacher_id);

-- 9. chat_history (EduMate AI Assistant conversations scoped strictly per user)
CREATE TABLE IF NOT EXISTS public.chat_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  message TEXT NOT NULL,
  subject_context TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_chat_history_user_created
  ON public.chat_history (user_id, created_at);

ALTER TABLE public.chat_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_read_own_chat_history" ON public.chat_history
  FOR SELECT USING (auth.uid()::text = user_id);

CREATE POLICY "users_insert_own_chat_history" ON public.chat_history
  FOR INSERT WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "users_delete_own_chat_history" ON public.chat_history
  FOR DELETE USING (auth.uid()::text = user_id);
