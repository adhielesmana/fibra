import { randomUUID } from "node:crypto";

const users = new Map();
const sessions = new Map();

function column(table, name) {
  return { table, name };
}

export const usersTable = {};
for (const name of ["id", "email", "username", "passwordHash", "createdAt"]) {
  usersTable[name] = column(usersTable, name);
}

export const sessionsTable = {};
for (const name of ["id", "userId", "tokenHash", "expiresAt", "createdAt"]) {
  sessionsTable[name] = column(sessionsTable, name);
}

export function resetAuthTestData() {
  users.clear();
  sessions.clear();
}

function matches(row, condition) {
  return !condition || row?.[condition.column.name] === condition.value;
}

function project(row, selection, user, session) {
  return Object.fromEntries(Object.entries(selection).map(([key, selectedColumn]) => {
    const source = selectedColumn.table === usersTable ? user ?? row : session ?? row;
    return [key, source[selectedColumn.name]];
  }));
}

function thenable(promise) {
  return {
    then(resolve, reject) {
      return promise.then(resolve, reject);
    },
  };
}

export const db = {
  insert(table) {
    return {
      values(values) {
        const promise = Promise.resolve().then(() => {
          if (table === usersTable) {
            if ([...users.values()].some((user) => user.email === values.email)) {
              throw Object.assign(new Error("duplicate email"), { code: "23505" });
            }
            const user = {
              id: randomUUID(),
              createdAt: new Date(),
              ...values,
            };
            users.set(user.id, user);
            return [user];
          }
          const session = {
            id: randomUUID(),
            createdAt: new Date(),
            ...values,
          };
          sessions.set(session.tokenHash, session);
          return [session];
        });
        return {
          ...thenable(promise),
          returning: async (selection) => (await promise).map((row) => project(row, selection)),
        };
      },
    };
  },
  select(selection) {
    let table;
    let condition;
    let joinedTable;
    const builder = {
      from(value) {
        table = value;
        return builder;
      },
      innerJoin(value) {
        joinedTable = value;
        return builder;
      },
      where(value) {
        condition = value;
        return builder;
      },
      async limit(limit) {
        let rows = [];
        if (table === usersTable) {
          rows = [...users.values()]
            .filter((user) => matches(user, condition))
            .slice(0, limit)
            .map((user) => project(user, selection, user));
        } else if (table === sessionsTable && joinedTable === usersTable) {
          rows = [...sessions.values()]
            .filter((session) => matches(session, condition))
            .flatMap((session) => {
              const user = users.get(session.userId);
              return user ? [project({}, selection, user, session)] : [];
            })
            .slice(0, limit);
        }
        return rows;
      },
    };
    return builder;
  },
  delete(table) {
    return {
      where(condition) {
        const promise = Promise.resolve().then(() => {
          if (table !== sessionsTable) return;
          for (const [key, session] of sessions) {
            if (matches(session, condition)) sessions.delete(key);
          }
        });
        return thenable(promise);
      },
    };
  },
};

export const pool = { end: async () => {} };
