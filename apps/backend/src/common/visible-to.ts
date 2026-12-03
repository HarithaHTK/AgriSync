import { applyDecorators } from "@nestjs/common";
import { ArrayNotEmpty, ArrayUnique, IsArray, IsIn } from "class-validator";

/** Who can see something on the market: any mix of buyers, sellers and suppliers. */
export const MARKET_ROLES = ["BUYER", "SELLER", "SUPPLIER"] as const;
export type MarketRoleName = (typeof MARKET_ROLES)[number];

const MESSAGE = "Tick at least one: buyers, sellers or suppliers.";

/** Validates a non-empty list of distinct market roles. */
export const IsVisibleTo = () =>
  applyDecorators(
    IsArray({ message: MESSAGE }),
    ArrayNotEmpty({ message: MESSAGE }),
    ArrayUnique({ message: "Tick each audience once." }),
    IsIn(MARKET_ROLES, { each: true, message: MESSAGE }),
  );

/** The ticked roles, de-duplicated and in a stable order (buyers, sellers, suppliers). */
export const normalizeVisibleTo = (list: readonly string[]): MarketRoleName[] => MARKET_ROLES.filter((r) => list.includes(r));
