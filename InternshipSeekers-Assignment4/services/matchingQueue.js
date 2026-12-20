const connectDB = require('../config/db');
const Student = require('../models/Student');
const Internship = require('../models/Internship');
const Match = require('../models/Match');
const { calculateMatch } = require('./matchingService');

// Coalesce rapid profile edits and job changes within this function instance.
// This is a latency optimization only; MongoDB remains the source of truth and
// the nightly job repairs/reconciles all pairs across serverless instances.
const pendingStudents = new Set();
const pendingInternships = new Set();
let flushPromise = null;

function queueStudentRefresh(studentId) {
  if (studentId) pendingStudents.add(String(studentId));
  return scheduleFlush();
}

function queueInternshipRefresh(internshipId) {
  if (internshipId) pendingInternships.add(String(internshipId));
  return scheduleFlush();
}

function scheduleFlush() {
  if (!flushPromise) {
    flushPromise = Promise.resolve().then(async () => {
      // Defer one microtask so updates arriving together can be handled once.
      const studentIds = [...pendingStudents];
      const internshipIds = [...pendingInternships];
      pendingStudents.clear();
      pendingInternships.clear();
      await refreshPairs({ studentIds, internshipIds });
    }).finally(() => {
      flushPromise = null;
      if (pendingStudents.size || pendingInternships.size) scheduleFlush();
    });
  }
  return flushPromise;
}

async function refreshPairs({ studentIds = [], internshipIds = [] } = {}) {
  await connectDB();
  const studentQuery = { isActive: true };
  const internshipQuery = { isActive: true };

  // If both change types arrive together, refresh the full active matrix so
  // the changed student and new internship both get all affected pairs.
  if (!(studentIds.length && internshipIds.length)) {
    if (studentIds.length) studentQuery._id = { $in: studentIds };
    if (internshipIds.length) internshipQuery._id = { $in: internshipIds };
  }

  const [students, internships] = await Promise.all([
    Student.find(studentQuery),
    Internship.find(internshipQuery)
  ]);
  return writeMatches(students, internships);
}

async function writeMatches(students, internships) {
  if (!students.length || !internships.length) return 0;
  const operations = [];
  for (const student of students) {
    for (const internship of internships) {
      const result = calculateMatch(student, internship);
      operations.push({
        updateOne: {
          filter: { studentId: student._id, internshipId: internship._id },
          update: {
            $set: {
              companyId: internship.companyId,
              matchScore: result.score,
              matchReason: result.reason,
              matchedAt: new Date()
            }
          },
          upsert: true
        }
      });
    }
  }
  if (operations.length) await Match.bulkWrite(operations, { ordered: false });
  return operations.length;
}

module.exports = { queueStudentRefresh, queueInternshipRefresh, refreshPairs };
