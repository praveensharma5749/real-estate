import postgres from "postgres";

export type Sql = postgres.Sql<{}>;

export function makeDb(url: string): Sql {
  return postgres(url, {
    transform: { ...postgres.camel, json: false },
    // bigint ids fit safely in a JS number for this app
    types: { int8: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } },
    onnotice: () => {},
    max: 10,
  }) as unknown as Sql;
}
