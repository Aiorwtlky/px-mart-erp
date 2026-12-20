import { roles } from "./policy";
export const demoRoles = [
  ["finance", roles.finance, 77, 42],
  ["hr", roles.hr, 19, 42],
  ["marketing", roles.marketing, 48, 42],
  ["production", roles.production + "（經辦）", 48, 68],
  ["production_review", roles.production + "（覆核）", 79, 20],
  ["admin", roles.admin, 26, 22],
] as const;
