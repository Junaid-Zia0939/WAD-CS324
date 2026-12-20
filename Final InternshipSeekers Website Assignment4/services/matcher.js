const connectDB = require('../config/db');
const Student = require('../models/Student');
const Internship = require('../models/Internship');
const Match = require('../models/Match');
const { calculateMatch } = require('./matchingService');

const BULK_WRITE_SIZE = 500;
function eligibleJobFilter() {
  return { isActive: true, $or: [{ deadline: null }, { deadline: { $gte: new Date() } }] };
}
async function writeMatchPairs(students, internships) {
  let pairsProcessed = 0;
  let operations = [];
  const matchedAt = new Date();
  for (const student of students) {
    for (const internship of internships) {
      const result = calculateMatch(student, internship);
      operations.push({ updateOne: {
        filter: { studentId: student._id, internshipId: internship._id },
        update: { $set: {
          companyId: internship.companyId,
          matchScore: result.score,
          matchReason: result.reason,
          matchedAt
        } },
        upsert: true
      } });
      pairsProcessed += 1;
      if (operations.length >= BULK_WRITE_SIZE) {
        await Match.bulkWrite(operations, { ordered: false });
        operations = [];
      }
    }
  }
  if (operations.length) await Match.bulkWrite(operations, { ordered: false });
  return pairsProcessed;
}

async function markInternshipsMatched(internships) {
  const ids = internships.map((internship) => internship._id);
  if (!ids.length) return;
  await Internship.updateMany({ _id: { $in: ids } }, { $set: { isMatched: true } });
}

async function runNightlyMatching() {
  await connectDB();
  const [students, internships] = await Promise.all([
    Student.find({ role: 'student', isActive: true }).lean(),
    Internship.find(eligibleJobFilter()).lean()
  ]);
  const pairsProcessed = await writeMatchPairs(students, internships);
  if (students.length) await markInternshipsMatched(internships);
  return { pairsProcessed, studentsProcessed: students.length, internshipsProcessed: internships.length };
}

async function runDeltaMatching() {
  await connectDB();
  const [students, internships] = await Promise.all([
    Student.find({ role: 'student', isActive: true }).lean(),
    Internship.find({
      ...eligibleJobFilter(),
      source: { $in: ['serpapi', 'ai_scraped'] },
      isMatched: { $ne: true }
    }).lean()
  ]);
  const pairsProcessed = await writeMatchPairs(students, internships);
  if (students.length && internships.length) await markInternshipsMatched(internships);
  return {
    pairsProcessed,
    studentsProcessed: students.length,
    internshipsProcessed: internships.length,
    pendingWithoutStudents: students.length === 0 ? internships.length : 0
  };
}

module.exports = { runNightlyMatching, runDeltaMatching };
