require("dotenv").config();
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL; // point to the test database!
const prisma = require("../db/prisma");
const httpMocks = require("node-mocks-http");
const EventEmitter = require("events").EventEmitter;
const waitForRouteHandlerCompletion = require("./waitForRouteHandlerCompletion");
const {
  index,
  show,
  create,
  update,
  deleteTask,
} = require("../controllers/taskController");

// a few useful globals
let user1 = null;
let user2 = null;
let saveRes = null;
let saveData = null;
let saveTaskId = null;

beforeAll(async () => {
  // clear database
  await prisma.task.deleteMany(); // delete all tasks
  await prisma.user.deleteMany(); // delete all users
  user1 = await prisma.user.create({data: { name: "Bob",
    email: "bob@sample.com", hashedPassword: "nonsense"}});
  user2 = await prisma.user.create({data: { name: "Alice",
    email: "alice@sample.com", hashedPassword: "nonsense"}});
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("testing task creation", () => {
  it("14. cant create a task without a user id", async () => {
    const req = httpMocks.createRequest({
      method: "POST",
      body: { title: "first task" },
    });
    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    expect.assertions(1);

    try {
      await waitForRouteHandlerCompletion(create,req, saveRes);
    } catch (e) {
      expect(e.name).toBe("TypeError");
    }
  });

  it("15. cant create a task with a bogus user id", async () => {
    const req = httpMocks.createRequest({
      method: "POST",
      body: { title: "first task" },
    });

    req.user = { id: -1 };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    expect.assertions(1);

    try {
      await waitForRouteHandlerCompletion(create, req, saveRes);
    } catch (e) {
      expect(e.name).toBe("PrismaClientKnownRequestError");
    }
  });

  it("16. creates a task with a valid user id", async () => {
    const req = httpMocks.createRequest({
      method: "POST",
      body: { title: "first task" },
    });

    req.user = { id: user1.id };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    await waitForRouteHandlerCompletion(create, req, saveRes);

    expect(saveRes.statusCode).toBe(201);
  });

  it("17. the returned object has the expected title", () => {
    saveData = saveRes._getJSONData();

    expect(saveData.title).toBe("first task");
  });

  it("18. the returned object has the correct isCompleted value", () => {
    expect(saveData.isCompleted).toBe(false);
  });

  it("19. the returned object does not have a userId", () => {
    saveTaskId = saveData.id;

    expect(saveData.userId).toBeUndefined();
  });
});

describe("test getting created tasks", () => {
  it("20. cant get a list of tasks without a user id", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
    });

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    expect.assertions(1);

    try {
      await waitForRouteHandlerCompletion(index, req, saveRes);
    } catch (e) {
      expect(e.name).toBe("TypeError");
    }
  });

  it("21. If you use user1's id on index() the call returns a 200 status.", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
    });
    req.user = { id: user1.id };
    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});
    await waitForRouteHandlerCompletion(index,req, saveRes);
    expect(saveRes.statusCode).toBe(200);
  });

  it("22. The returned object has a tasks array of length 1.", async () => {
    saveData = saveRes._getJSONData(); // reusing saveRes
    expect(saveData.tasks).toHaveLength(1);
  });

  it("23. The title in the first array object is as expected.", () => {
    expect(saveData.tasks[0].title).toBe("first task");
  });

  it("24. The first array object does not contain a userId.", () => {
    expect(saveData.tasks[0].userId).toBeUndefined();
  });

  it("25. User2 gets a 404 when retrieving the list of tasks.", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
    });

    req.user = { id: user2.id };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    await waitForRouteHandlerCompletion(index, req, saveRes);

    expect(saveRes.statusCode).toBe(404);
  });

  it("26. User1 can retrieve the created task using show().", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
    });

    req.user = { id: user1.id };
    req.params = { id: saveTaskId.toString() };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    await waitForRouteHandlerCompletion(show, req, saveRes);

    expect(saveRes.statusCode).toBe(200);
  });

  it("27. User2 cannot retrieve this task entry.", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
    });

    req.user = { id: user2.id };
    req.params = { id: saveTaskId.toString() };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    await waitForRouteHandlerCompletion(show, req, saveRes);

    expect(saveRes.statusCode).toBe(404);
  });
});

describe("testing task update and delete", () => {
  it("28. User1 can set isCompleted to true.", async () => {
    const req = httpMocks.createRequest({
      method: "PATCH",
      body: { isCompleted: true },
    });

    req.user = { id: user1.id };
    req.params = { id: saveTaskId.toString() };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    await waitForRouteHandlerCompletion(update, req, saveRes);

    saveData = saveRes._getJSONData();

    expect(saveData.isCompleted).toBe(true);
  });

  it("29. User2 cannot update this task.", async () => {
    const req = httpMocks.createRequest({
      method: "PATCH",
      body: { isCompleted: false },
    });

    req.user = { id: user2.id };
    req.params = { id: saveTaskId.toString() };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    await waitForRouteHandlerCompletion(update, req, saveRes);

    expect(saveRes.statusCode).toBe(404);
  });

  it("30. User2 cannot delete this task.", async () => {
    const req = httpMocks.createRequest({
      method: "DELETE",
    });

    req.user = { id: user2.id };
    req.params = { id: saveTaskId.toString() };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    await waitForRouteHandlerCompletion(deleteTask, req, saveRes);

    expect(saveRes.statusCode).toBe(404);
  });

  it("31. User1 can delete this task.", async () => {
    const req = httpMocks.createRequest({
      method: "DELETE",
    });

    req.user = { id: user1.id };
    req.params = { id: saveTaskId.toString() };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    await waitForRouteHandlerCompletion(deleteTask, req, saveRes);

    expect(saveRes.statusCode).toBe(200);
  });

  it("32. Retrieving user1's tasks now returns a 404.", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
    });

    req.user = { id: user1.id };

    saveRes = httpMocks.createResponse({eventEmitter: EventEmitter});

    await waitForRouteHandlerCompletion(index, req, saveRes);

    expect(saveRes.statusCode).toBe(404);
  });
});

// Testing task sorting functionality
describe("testing task sorting", () => {
  beforeAll(async () => {
    await prisma.task.createMany({
      data: [
        {
          title: "Alpha task",
          isCompleted: true,
          createdAt: new Date("2026-01-02T10:00:00Z"),
          userId: user1.id,
        },
        {
          title: "Zebra task",
          isCompleted: false,
          createdAt: new Date("2026-01-01T10:00:00Z"),
          userId: user1.id,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.task.deleteMany({
      where: {
        userId: user1.id,
        title: {
          in: ["Alpha task", "Zebra task"],
        },
      },
    });
  });

  it.each([
    ["createdAt", "asc", ["Zebra task", "Alpha task"]],
    ["createdAt", "desc", ["Alpha task", "Zebra task"]],
    ["title", "asc", ["Alpha task", "Zebra task"]],
    ["title", "desc", ["Zebra task", "Alpha task"]],
    ["isCompleted", "asc", ["Zebra task", "Alpha task"]],
    ["isCompleted", "desc", ["Alpha task", "Zebra task"]],
  ])("sorts tasks by %s in %s order", async (
    sortBy,
    sortDirection,
    expectedTitles
  ) => {
    const req = httpMocks.createRequest({
      method: "GET",
      query: { sortBy, sortDirection },
    });

    req.user = { id: user1.id };

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(index, req, res);

    expect(res.statusCode).toBe(200);

    const data = res._getJSONData();

    expect(data.tasks.map((task) => task.title))
      .toEqual(expectedTitles);
  });

  it.each([
    ["invalidField", "asc"],
    ["createdAt", "invalidDirection"],
  ])("rejects invalid sorting parameters: %s, %s", async (
    sortBy,
    sortDirection
  ) => {
    const req = httpMocks.createRequest({
      method: "GET",
      query: { sortBy, sortDirection },
    });

    req.user = { id: user1.id };

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(index, req, res);

    expect(res.statusCode).toBe(400);
    expect(res._getJSONData().message)
      .toBe("Invalid sorting parameters");
  });
});