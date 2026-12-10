import { AcademicStream } from '../types/estudy';

export interface GradeStageInfo {
  gradeNumber: number;
  name: string;
  stage: 'Primary' | 'Middle' | 'Junior Secondary' | 'Senior Secondary';
  subjects: { name: string; code: string; stream: AcademicStream }[];
}

export const ETHIOPIAN_GRADES: GradeStageInfo[] = [
  {
    gradeNumber: 1,
    name: 'Grade 1',
    stage: 'Primary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-1', stream: 'general' },
      { name: 'English', code: 'ENG-1', stream: 'general' },
      { name: 'Amharic', code: 'AMH-1', stream: 'general' },
      { name: 'Afaan Oromoo', code: 'ORO-1', stream: 'general' },
      { name: 'Environmental Science', code: 'ENV-1', stream: 'general' },
    ],
  },
  {
    gradeNumber: 2,
    name: 'Grade 2',
    stage: 'Primary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-2', stream: 'general' },
      { name: 'English', code: 'ENG-2', stream: 'general' },
      { name: 'Amharic', code: 'AMH-2', stream: 'general' },
      { name: 'Afaan Oromoo', code: 'ORO-2', stream: 'general' },
      { name: 'Environmental Science', code: 'ENV-2', stream: 'general' },
    ],
  },
  {
    gradeNumber: 3,
    name: 'Grade 3',
    stage: 'Primary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-3', stream: 'general' },
      { name: 'English', code: 'ENG-3', stream: 'general' },
      { name: 'Amharic', code: 'AMH-3', stream: 'general' },
      { name: 'Afaan Oromoo', code: 'ORO-3', stream: 'general' },
      { name: 'Environmental Science', code: 'ENV-3', stream: 'general' },
    ],
  },
  {
    gradeNumber: 4,
    name: 'Grade 4',
    stage: 'Primary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-4', stream: 'general' },
      { name: 'English', code: 'ENG-4', stream: 'general' },
      { name: 'Amharic', code: 'AMH-4', stream: 'general' },
      { name: 'Afaan Oromoo', code: 'ORO-4', stream: 'general' },
      { name: 'Environmental Science', code: 'ENV-4', stream: 'general' },
    ],
  },
  {
    gradeNumber: 5,
    name: 'Grade 5',
    stage: 'Middle',
    subjects: [
      { name: 'Mathematics', code: 'MATH-5', stream: 'general' },
      { name: 'English', code: 'ENG-5', stream: 'general' },
      { name: 'Amharic', code: 'AMH-5', stream: 'general' },
      { name: 'Afaan Oromoo', code: 'ORO-5', stream: 'general' },
      { name: 'General Science', code: 'GSCI-5', stream: 'general' },
      { name: 'Social Studies', code: 'SOC-5', stream: 'general' },
    ],
  },
  {
    gradeNumber: 6,
    name: 'Grade 6',
    stage: 'Middle',
    subjects: [
      { name: 'Mathematics', code: 'MATH-6', stream: 'general' },
      { name: 'English', code: 'ENG-6', stream: 'general' },
      { name: 'Amharic', code: 'AMH-6', stream: 'general' },
      { name: 'Afaan Oromoo', code: 'ORO-6', stream: 'general' },
      { name: 'General Science', code: 'GSCI-6', stream: 'general' },
      { name: 'Social Studies', code: 'SOC-6', stream: 'general' },
    ],
  },
  {
    gradeNumber: 7,
    name: 'Grade 7',
    stage: 'Junior Secondary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-7', stream: 'general' },
      { name: 'English', code: 'ENG-7', stream: 'general' },
      { name: 'General Science', code: 'GSCI-7', stream: 'general' },
      { name: 'Social Studies', code: 'SOC-7', stream: 'general' },
      { name: 'Citizenship Education', code: 'CIT-7', stream: 'general' },
      { name: 'Information Technology', code: 'ICT-7', stream: 'general' },
      { name: 'Amharic', code: 'AMH-7', stream: 'general' },
      { name: 'Afaan Oromoo', code: 'ORO-7', stream: 'general' },
    ],
  },
  {
    gradeNumber: 8,
    name: 'Grade 8',
    stage: 'Junior Secondary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-8', stream: 'general' },
      { name: 'English', code: 'ENG-8', stream: 'general' },
      { name: 'General Science', code: 'GSCI-8', stream: 'general' },
      { name: 'Social Studies', code: 'SOC-8', stream: 'general' },
      { name: 'Citizenship Education', code: 'CIT-8', stream: 'general' },
      { name: 'Information Technology', code: 'ICT-8', stream: 'general' },
      { name: 'Amharic', code: 'AMH-8', stream: 'general' },
      { name: 'Afaan Oromoo', code: 'ORO-8', stream: 'general' },
    ],
  },
  {
    gradeNumber: 9,
    name: 'Grade 9',
    stage: 'Senior Secondary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-9', stream: 'general' },
      { name: 'Physics', code: 'PHYS-9', stream: 'general' },
      { name: 'Chemistry', code: 'CHEM-9', stream: 'general' },
      { name: 'Biology', code: 'BIO-9', stream: 'general' },
      { name: 'English', code: 'ENG-9', stream: 'general' },
      { name: 'Geography', code: 'GEO-9', stream: 'general' },
      { name: 'History', code: 'HIST-9', stream: 'general' },
      { name: 'Economics', code: 'ECON-9', stream: 'general' },
      { name: 'Citizenship Education', code: 'CIT-9', stream: 'general' },
      { name: 'Information Technology', code: 'ICT-9', stream: 'general' },
    ],
  },
  {
    gradeNumber: 10,
    name: 'Grade 10',
    stage: 'Senior Secondary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-10', stream: 'general' },
      { name: 'Physics', code: 'PHYS-10', stream: 'general' },
      { name: 'Chemistry', code: 'CHEM-10', stream: 'general' },
      { name: 'Biology', code: 'BIO-10', stream: 'general' },
      { name: 'English', code: 'ENG-10', stream: 'general' },
      { name: 'Geography', code: 'GEO-10', stream: 'general' },
      { name: 'History', code: 'HIST-10', stream: 'general' },
      { name: 'Economics', code: 'ECON-10', stream: 'general' },
      { name: 'Citizenship Education', code: 'CIT-10', stream: 'general' },
      { name: 'Information Technology', code: 'ICT-10', stream: 'general' },
    ],
  },
  {
    gradeNumber: 11,
    name: 'Grade 11',
    stage: 'Senior Secondary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-11', stream: 'general' },
      { name: 'English', code: 'ENG-11', stream: 'general' },
      { name: 'Physics', code: 'PHYS-11', stream: 'natural' },
      { name: 'Chemistry', code: 'CHEM-11', stream: 'natural' },
      { name: 'Biology', code: 'BIO-11', stream: 'natural' },
      { name: 'Information Technology', code: 'ICT-11', stream: 'general' },
      { name: 'Geography', code: 'GEO-11', stream: 'social' },
      { name: 'History', code: 'HIST-11', stream: 'social' },
      { name: 'Economics', code: 'ECON-11', stream: 'social' },
    ],
  },
  {
    gradeNumber: 12,
    name: 'Grade 12',
    stage: 'Senior Secondary',
    subjects: [
      { name: 'Mathematics', code: 'MATH-12', stream: 'general' },
      { name: 'English', code: 'ENG-12', stream: 'general' },
      { name: 'Physics', code: 'PHYS-12', stream: 'natural' },
      { name: 'Chemistry', code: 'CHEM-12', stream: 'natural' },
      { name: 'Biology', code: 'BIO-12', stream: 'natural' },
      { name: 'Information Technology', code: 'ICT-12', stream: 'general' },
      { name: 'Geography', code: 'GEO-12', stream: 'social' },
      { name: 'History', code: 'HIST-12', stream: 'social' },
      { name: 'Economics', code: 'ECON-12', stream: 'social' },
    ],
  },
];

export function getSubjectsForGrade(gradeNumber: number, stream?: AcademicStream) {
  const grade = ETHIOPIAN_GRADES.find((g) => g.gradeNumber === gradeNumber) || ETHIOPIAN_GRADES[9];
  if (!stream || stream === 'general' || gradeNumber < 11) {
    return grade.subjects;
  }
  return grade.subjects.filter((s) => s.stream === 'general' || s.stream === stream);
}
