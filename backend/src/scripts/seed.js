const dotenv = require("dotenv");
const Department = require("../models/department.model");
const Employee = require("../models/employee.model");
const Task = require("../models/task.model");
const TaskComment = require("../models/taskComment.model");
const TaskActivity = require("../models/taskActivity.model");
const {
  connectDB,
  disconnectDB,
  extractDbNameFromUri,
} = require("../config/db");
const { validatePasswordRules } = require("../utils/validation");

const DEMO_DEPARTMENTS = [
  {
    name: "Product Engineering",
    description: "Core web platform, APIs, and reliability engineering.",
    managerEmail: "ananya.kulkarni@crewflow.local",
  },
  {
    name: "Design Systems",
    description: "Interface design, accessibility standards, and component tokens.",
    managerEmail: "rohan.deshmukh@crewflow.local",
  },
  {
    name: "Customer Operations",
    description: "Onboarding support, account health, and workflow triage.",
    managerEmail: "meera.iyer@crewflow.local",
  },
  {
    name: "People & Culture",
    description: "Hiring coordination, onboarding programs, and internal operations.",
    managerEmail: null,
  },
];

const DEMO_EMPLOYEES = [
  {
    name: "Ananya Kulkarni",
    email: "ananya.kulkarni@crewflow.local",
    role: "employee",
    jobTitle: "Engineering Lead",
    department: "Product Engineering",
    status: "active",
    bio: "Leads backend architecture and sprint execution for CrewFlow.",
  },
  {
    name: "Kabir Malhotra",
    email: "kabir.malhotra@crewflow.local",
    role: "employee",
    jobTitle: "Backend Developer",
    department: "Product Engineering",
    status: "active",
    bio: "Focuses on MongoDB data modeling and API security.",
  },
  {
    name: "Rohan Deshmukh",
    email: "rohan.deshmukh@crewflow.local",
    role: "employee",
    jobTitle: "Senior Product Designer",
    department: "Design Systems",
    status: "active",
    bio: "Maintains CrewFlow design tokens and responsive layouts.",
  },
  {
    name: "Sneha Nair",
    email: "sneha.nair@crewflow.local",
    role: "employee",
    jobTitle: "Frontend Engineer",
    department: "Design Systems",
    status: "active",
    bio: "Builds accessible React interfaces and Kanban interactions.",
  },
  {
    name: "Meera Iyer",
    email: "meera.iyer@crewflow.local",
    role: "employee",
    jobTitle: "Operations Lead",
    department: "Customer Operations",
    status: "active",
    bio: "Coordinates onboarding schedules and cross-team handoffs.",
  },
  {
    name: "Arjun Verma",
    email: "arjun.verma@crewflow.local",
    role: "employee",
    jobTitle: "Support Specialist",
    department: "Customer Operations",
    status: "active",
    bio: "Handles workspace setup queries and triage checklists.",
  },
  {
    name: "Neha Choudhary",
    email: "neha.choudhary@crewflow.local",
    role: "employee",
    jobTitle: "People Coordinator",
    department: "People & Culture",
    status: "active",
    bio: "Supports employee onboarding and quarterly reviews.",
  },
  {
    name: "Vikram Sethi",
    email: "vikram.sethi@crewflow.local",
    role: "employee",
    jobTitle: "QA Analyst (Former)",
    department: "Product Engineering",
    status: "inactive",
    bio: "Previously managed regression testing checklists.",
  },
];

function daysFromTodayUTC(offsetDays) {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)
  );
}

function buildDemoTasks() {
  return [
    {
      title: "Finalize Q1 API rate-limit thresholds",
      description: "Review login and refresh limiter thresholds before pilot launch.",
      status: "in-progress",
      priority: "high",
      assigneeEmail: "ananya.kulkarni@crewflow.local",
      dueOffset: 2,
      comment: {
        authorEmail: "kabir.malhotra@crewflow.local",
        body: "Checked baseline local traffic; 20 auth requests per 15 min looks reasonable.",
      },
    },
    {
      title: "Audit MongoDB index usage on task queries",
      description: "Confirm compound indexes cover status, assignee, and due-date sorting.",
      status: "todo",
      priority: "high",
      assigneeEmail: "kabir.malhotra@crewflow.local",
      dueOffset: -3,
      comment: {
        authorEmail: "ananya.kulkarni@crewflow.local",
        body: "Prioritize the overdue filter path first during review.",
      },
    },
    {
      title: "Refresh Slate and Indigo color tokens",
      description: "Verify contrast ratios across both light and dark themes.",
      status: "completed",
      priority: "medium",
      assigneeEmail: "rohan.deshmukh@crewflow.local",
      dueOffset: -5,
    },
    {
      title: "Build keyboard navigation for Kanban cards",
      description: "Ensure left/right status actions have clear aria labels.",
      status: "in-progress",
      priority: "medium",
      assigneeEmail: "sneha.nair@crewflow.local",
      dueOffset: 5,
    },
    {
      title: "Draft employee onboarding checklist",
      description: "Document first-login password change and profile setup steps.",
      status: "completed",
      priority: "low",
      assigneeEmail: "meera.iyer@crewflow.local",
      dueOffset: -2,
    },
    {
      title: "Prepare customer FAQ for workspace roles",
      description: "Explain admin vs employee permissions in plain language.",
      status: "todo",
      priority: "medium",
      assigneeEmail: "arjun.verma@crewflow.local",
      dueOffset: 7,
    },
    {
      title: "Schedule quarterly department review calls",
      description: "Align managers on active headcount and upcoming priorities.",
      status: "todo",
      priority: "low",
      assigneeEmail: "neha.choudhary@crewflow.local",
      dueOffset: 10,
    },
    {
      title: "Archive legacy regression test notes",
      description: "Pending reassignment after QA handoff.",
      status: "todo",
      priority: "high",
      assigneeEmail: "vikram.sethi@crewflow.local",
      dueOffset: -1,
    },
    {
      title: "Document avatar upload validation errors",
      description: "List supported image formats and the 2 MB size cap clearly.",
      status: "completed",
      priority: "low",
      assigneeEmail: "kabir.malhotra@crewflow.local",
      dueOffset: -4,
    },
    {
      title: "Design empty state cards for dashboard panels",
      description: "Keep copy concise when no overdue or upcoming tasks exist.",
      status: "todo",
      priority: "medium",
      assigneeEmail: "rohan.deshmukh@crewflow.local",
      dueOffset: 4,
    },
  ];
}

function assertSafeSeedDatabase(connection, mongoUrl, { allowTestDb = false } = {}) {
  const actualDbName = connection.db.databaseName;
  const expectedDbName = extractDbNameFromUri(mongoUrl);

  if (!expectedDbName || actualDbName !== expectedDbName) {
    throw new Error(
      `Seed aborted: connected DB "${actualDbName}" does not match configured URI DB "${expectedDbName}"`
    );
  }

  const lower = actualDbName.toLowerCase();
  if (lower.includes("prod")) {
    throw new Error(`Seed aborted: refusing to run on production-like DB "${actualDbName}"`);
  }

  if (!allowTestDb && lower.endsWith("_test")) {
    throw new Error(`Seed aborted: refusing to run demo seed against test DB "${actualDbName}"`);
  }
}

function assertValidPassword(password, label) {
  const errors = validatePasswordRules(password, label);
  if (errors.length > 0) {
    throw new Error(`${label} invalid: ${errors.map((e) => e.message).join("; ")}`);
  }
}

async function runSeed({
  mongoUrl,
  nodeEnv = "development",
  adminEmail,
  adminPassword,
  demoPassword,
  allowTestDb = false,
  manageConnection = true,
  logger = console,
} = {}) {
  if (nodeEnv === "production") {
    throw new Error("Seed aborted: refusing to run when NODE_ENV is production");
  }

  if (!mongoUrl) {
    throw new Error("MONGO_URL is required to run the seed script");
  }

  const normalizedAdminEmail = (adminEmail || "").trim().toLowerCase();
  if (!normalizedAdminEmail || !adminPassword) {
    throw new Error(
      "Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in backend/.env before running `npm run seed`"
    );
  }
  assertValidPassword(adminPassword, "SEED_ADMIN_PASSWORD");

  const effectiveDemoPassword = demoPassword || adminPassword;
  assertValidPassword(effectiveDemoPassword, "SEED_DEMO_PASSWORD");

  const summary = {
    adminCreated: false,
    departmentsCreated: 0,
    employeesCreated: 0,
    managersAssigned: 0,
    tasksCreated: 0,
    commentsCreated: 0,
    activitiesCreated: 0,
  };

  let connection;
  try {
    if (manageConnection) {
      connection = await connectDB(mongoUrl);
    } else {
      const mongoose = require("mongoose");
      connection = mongoose.connection;
    }

    assertSafeSeedDatabase(connection, mongoUrl, { allowTestDb });

    // 1. Initial admin (never overwrite password or duplicate on repeated runs)
    let admin = await Employee.findOne({ email: normalizedAdminEmail });
    if (!admin) {
      admin = await Employee.create({
        name: "CrewFlow Admin",
        email: normalizedAdminEmail,
        password: adminPassword,
        role: "admin",
        jobTitle: "Workspace Administrator",
        bio: "Initial administrator account for local CrewFlow development.",
        status: "active",
        mustChangePassword: false,
      });
      summary.adminCreated = true;
    }

    // 2. Departments (create without manager first)
    const deptByName = new Map();
    for (const item of DEMO_DEPARTMENTS) {
      let dept = await Department.findOne({ name: item.name });
      if (!dept) {
        dept = await Department.create({
          name: item.name,
          description: item.description,
          manager: null,
        });
        summary.departmentsCreated += 1;
      }
      deptByName.set(dept.name, dept);
    }

    // 3. Employees (never overwrite existing users or reset passwords)
    const employeeByEmail = new Map([[admin.email, admin]]);
    for (const item of DEMO_EMPLOYEES) {
      let emp = await Employee.findOne({ email: item.email });
      if (!emp) {
        const dept = deptByName.get(item.department);
        emp = await Employee.create({
          name: item.name,
          email: item.email,
          password: effectiveDemoPassword,
          role: item.role,
          jobTitle: item.jobTitle,
          bio: item.bio,
          department: dept ? dept._id : null,
          status: item.status,
          mustChangePassword: item.status === "active",
        });
        summary.employeesCreated += 1;
      }
      employeeByEmail.set(emp.email, emp);
    }

    // 4. Assign managers only if currently null and candidate is active in that dept
    for (const item of DEMO_DEPARTMENTS) {
      if (!item.managerEmail) continue;
      const dept = deptByName.get(item.name);
      const candidate = employeeByEmail.get(item.managerEmail);
      if (
        dept &&
        !dept.manager &&
        candidate &&
        candidate.status === "active" &&
        candidate.department?.toString() === dept._id.toString()
      ) {
        dept.manager = candidate._id;
        await dept.save();
        summary.managersAssigned += 1;
      }
    }

    // 5. Tasks, comments, and initial activities
    for (const item of buildDemoTasks()) {
      let task = await Task.findOne({ title: item.title });
      const assignee = employeeByEmail.get(item.assigneeEmail);
      if (!assignee) continue;

      if (!task) {
        const isCompleted = item.status === "completed";
        task = await Task.create({
          title: item.title,
          description: item.description,
          status: item.status,
          priority: item.priority,
          assignedTo: assignee._id,
          createdBy: admin._id,
          dueDate: daysFromTodayUTC(item.dueOffset),
          completedAt: isCompleted ? new Date() : null,
        });
        summary.tasksCreated += 1;

        await TaskActivity.create({
          task: task._id,
          actor: admin._id,
          action: "created",
          field: "assignedTo",
          fromValue: "",
          toValue: assignee.name,
        });
        summary.activitiesCreated += 1;
      }

      if (item.comment) {
        const author = employeeByEmail.get(item.comment.authorEmail);
        if (author) {
          const existingComment = await TaskComment.findOne({
            task: task._id,
            author: author._id,
            body: item.comment.body,
          });
          if (!existingComment) {
            await TaskComment.create({
              task: task._id,
              author: author._id,
              body: item.comment.body,
            });
            summary.commentsCreated += 1;

            await TaskActivity.create({
              task: task._id,
              actor: author._id,
              action: "comment_added",
              field: "comment",
              fromValue: "",
              toValue: "Comment added",
            });
            summary.activitiesCreated += 1;
          }
        }
      }
    }

    logger.log(
      `[seed] Complete on DB "${connection.db.databaseName}": ` +
        `adminCreated=${summary.adminCreated}, ` +
        `departments=${summary.departmentsCreated}, ` +
        `employees=${summary.employeesCreated}, ` +
        `managers=${summary.managersAssigned}, ` +
        `tasks=${summary.tasksCreated}, ` +
        `comments=${summary.commentsCreated}, ` +
        `activities=${summary.activitiesCreated}`
    );

    return summary;
  } finally {
    if (manageConnection) {
      await disconnectDB();
    }
  }
}

if (require.main === module) {
  dotenv.config({ quiet: true });
  runSeed({
    mongoUrl: process.env.MONGO_URL,
    nodeEnv: process.env.NODE_ENV || "development",
    adminEmail: process.env.SEED_ADMIN_EMAIL,
    adminPassword: process.env.SEED_ADMIN_PASSWORD,
    demoPassword: process.env.SEED_DEMO_PASSWORD,
  }).catch((err) => {
    console.error("[seed] Failed:", err.message);
    process.exit(1);
  });
}

module.exports = { runSeed, assertSafeSeedDatabase };
