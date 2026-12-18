export type RoleType = 'APPLICANT' | 'JOB_PROVIDER' | 'ADMIN'
export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'DELETED'
export type AvailabilityStatus =
  | 'IMMEDIATELY_AVAILABLE'
  | 'AVAILABLE_WITHIN_TWO_WEEKS'
  | 'AVAILABLE_WITHIN_ONE_MONTH'
  | 'NOT_AVAILABLE'
export type ProficiencyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT'
export type VerificationStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED'
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP' | 'FREELANCE'
export type WorkplaceType = 'ONSITE' | 'REMOTE' | 'HYBRID'
export type JobStatus = 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'PAUSED' | 'CLOSED' | 'REJECTED'
export type ApplicationStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'SHORTLISTED'
  | 'INTERVIEW'
  | 'OFFERED'
  | 'HIRED'
  | 'REJECTED'
  | 'WITHDRAWN'
export type InterviewType = 'ONLINE' | 'PHONE' | 'ONSITE'
export type InterviewStatus = 'SCHEDULED' | 'RESCHEDULED' | 'CANCELLED' | 'COMPLETED'
export type ReportTargetType = 'JOB' | 'COMPANY' | 'USER'
export type ReportStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED'

export interface PageMeta {
  size: number
  number: number
  totalElements: number
  totalPages: number
}

export interface PageResponse<T> {
  content: T[]
  page: PageMeta
}

export interface LoginResponse {
  accessToken: string
  tokenType: string
  userId: number
  email: string
  role: RoleType
}

export interface RegisterResponse {
  userId: number
  email: string
  firstName: string
  lastName: string
  role: RoleType
  accountStatus: AccountStatus
  emailVerified: boolean
  message: string
}

export interface UserResponse {
  id: number
  email: string
  firstName: string
  lastName: string
  phone: string | null
  role: RoleType
  accountStatus: AccountStatus
  emailVerified: boolean
  createdAt: string
  updatedAt: string
}

export interface MessageResponse {
  message: string
  timestamp: string
}

export interface EducationResponse {
  id: number
  institution: string
  degree: string
  fieldOfStudy: string | null
  startDate: string
  endDate: string | null
  isCurrent: boolean
  grade: string | null
  description: string | null
}

export interface ExperienceResponse {
  id: number
  companyName: string
  jobTitle: string
  location: string | null
  employmentType: string | null
  startDate: string
  endDate: string | null
  isCurrent: boolean
  description: string | null
}

export interface SkillResponse {
  id: number
  skillName: string
  proficiencyLevel: ProficiencyLevel
  yearsOfExperience: number | null
}

export interface CertificationResponse {
  id: number
  name: string
  issuingOrganization: string
  issueDate: string | null
  expiryDate: string | null
  credentialId: string | null
  credentialUrl: string | null
}

export interface ApplicantProfileResponse {
  id: number
  userId: number
  firstName: string
  lastName: string
  email: string
  headline: string | null
  summary: string | null
  dateOfBirth: string | null
  location: string | null
  profilePictureUrl: string | null
  expectedSalary: number | null
  yearsOfExperience: number | null
  availability: AvailabilityStatus
  resumeUrl: string | null
  portfolioUrl: string | null
  linkedinUrl: string | null
  githubUrl: string | null
  completenessScore: number
  educations: EducationResponse[]
  experiences: ExperienceResponse[]
  skills: SkillResponse[]
  certifications: CertificationResponse[]
}

export interface ResumeResponse {
  id: number
  originalFilename: string
  contentType: string
  fileSizeBytes: number
  isDefault: boolean
  createdAt: string
}

export interface CompanyProviderResponse {
  id: number
  name: string
  slug: string
  description: string | null
  industry: string | null
  companySize: string | null
  website: string | null
  logoUrl: string | null
  headquarters: string | null
  contactEmail: string | null
  contactPhone: string | null
  verificationStatus: VerificationStatus
  verifiedAt: string | null
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
}

export interface CompanyPublicResponse {
  id: number
  name: string
  slug: string
  description: string | null
  industry: string | null
  companySize: string | null
  website: string | null
  logoUrl: string | null
  headquarters: string | null
  verificationStatus: VerificationStatus
  verified: boolean
  verifiedAt: string | null
  createdAt: string
}

export interface CompanyVerificationResponse {
  id: number
  companyId: number
  previousStatus: VerificationStatus | null
  newStatus: VerificationStatus
  notes: string | null
  createdAt: string
  reviewedAt: string | null
}

export interface JobCategoryResponse {
  id: number
  name: string
  slug: string
  active: boolean
}

export interface JobPublicResponse {
  id: number
  title: string
  slug: string
  description: string
  responsibilities: string | null
  requirements: string | null
  qualifications: string | null
  employmentType: EmploymentType
  workplaceType: WorkplaceType
  minExperienceYears: number | null
  maxExperienceYears: number | null
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string | null
  salaryVisible: boolean
  location: string
  vacancies: number
  applicationDeadline: string | null
  publishedAt: string | null
  categoryName: string | null
  categorySlug: string | null
  companyName: string
  companySlug: string
  companyVerified: boolean
  skills: string[]
}

export interface JobProviderResponse {
  id: number
  companyId: number
  companyName: string
  companySlug: string
  categoryId: number | null
  categoryName: string | null
  title: string
  slug: string
  description: string
  responsibilities: string | null
  requirements: string | null
  qualifications: string | null
  employmentType: EmploymentType
  workplaceType: WorkplaceType
  minExperienceYears: number | null
  maxExperienceYears: number | null
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string | null
  salaryVisible: boolean
  location: string
  vacancies: number
  applicationDeadline: string | null
  status: JobStatus
  moderationNote: string | null
  publishedAt: string | null
  skills: string[]
  createdAt: string
  updatedAt: string
}

export interface ApplicationStatusHistoryResponse {
  id: number
  fromStatus: ApplicationStatus | null
  toStatus: ApplicationStatus
  changedByRole: RoleType
  reason: string | null
  changedAt: string
}

export interface ApplicationApplicantResponse {
  id: number
  jobId: number
  jobTitle: string
  jobSlug: string
  companyName: string
  companySlug: string
  resumeId: number
  resumeFilenameSnapshot: string
  coverLetter: string | null
  status: ApplicationStatus
  appliedAt: string
  updatedAt: string
  withdrawnAt: string | null
  history: ApplicationStatusHistoryResponse[]
}

export interface ApplicationProviderResponse {
  id: number
  jobId: number
  jobTitle: string
  applicantUserId: number
  applicantName: string
  applicantEmail: string
  applicantHeadline: string | null
  applicantLocation: string | null
  yearsOfExperience: number | null
  expectedSalary: number | null
  resumeId: number
  resumeDownloadUrl: string
  resumeFilenameSnapshot: string
  coverLetter: string | null
  screeningAnswersJson: string | null
  status: ApplicationStatus
  providerInternalNotes: string | null
  appliedAt: string
  updatedAt: string
  withdrawnAt: string | null
  history: ApplicationStatusHistoryResponse[]
}

export interface SavedJobResponse {
  id: number
  job: JobPublicResponse
  savedAt: string
}

export interface InterviewResponse {
  id: number
  applicationId: number
  jobId: number
  jobTitle: string
  companyName: string
  interviewType: InterviewType
  scheduledStart: string
  scheduledEnd: string
  timezone: string
  meetingLocationOrLink: string
  notes: string | null
  status: InterviewStatus
  createdAt: string
  updatedAt: string
}

export interface NotificationResponse {
  id: number
  eventType: string
  title: string
  message: string
  referenceType: string | null
  referenceId: number | null
  read: boolean
  readAt: string | null
  emailStatus: string
  createdAt: string
}

export interface AdminDashboardResponse {
  totalUsers: number
  activeUsers: number
  suspendedUsers: number
  totalApplicants: number
  totalProviders: number
  totalCompanies: number
  pendingCompanies: number
  verifiedCompanies: number
  totalJobs: number
  publishedJobs: number
  pendingJobs: number
  closedJobs: number
  totalApplications: number
  openReports: number
}

export interface ReportResponse {
  id: number
  reporterUserId: number
  reporterEmail: string
  targetType: ReportTargetType
  targetId: number
  reason: string
  details: string | null
  status: ReportStatus
  resolvedById: number | null
  resolutionNote: string | null
  createdAt: string
  resolvedAt: string | null
}

export interface AuditLogResponse {
  id: number
  actorUserId: number
  actorEmail: string
  actorRole: RoleType
  action: string
  targetType: string
  targetId: number | null
  metadataJson: string | null
  ipAddress: string | null
  createdAt: string
}

export interface AuditLogCleanupResponse {
  deletedCount: number
  message: string
}
