export const ORIGIN = 'https://student.srmap.edu.in';
const ROOT = `${ORIGIN}/srmapstudentcorner`;

export const ENDPOINTS = {
  home: `${ROOT}/`,
  loginPage: `${ROOT}/StudentLoginPage`,
  login: `${ROOT}/StudentLoginToPortal`,
  captcha: `${ROOT}/captchas`,
  dashboard: `${ROOT}/HRDSystem`,
  report: `${ROOT}/students/report/studentreportresources.jsp`,
  todayAttendance: `${ROOT}/students/transaction/studentattendance.jsp`,
  attendanceCode: `${ROOT}/students/transaction/studentattendanceresources.jsp`,
  feedbackSubjects: `${ROOT}/students/transaction/subjectwisefeedback.jsp`,
  feedbackForm: `${ROOT}/students/transaction/subjectwisefeedbackresources.jsp`,
  passwordOtp: `${ROOT}/StudentPasswordResetInitiate`,
  passwordChange: `${ROOT}/usermanager/loginmanager/loginmanagerresources.jsp`
} as const;