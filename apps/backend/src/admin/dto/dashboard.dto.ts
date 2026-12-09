import { ApiProperty, ApiSchema } from "@nestjs/swagger";
import { EffectiveAiDto } from "../../ai-settings/dto/ai-settings.dto.js";
import { ROLES, type RoleName } from "../../auth/dto/auth.dto.js";

@ApiSchema({ name: "RoleCounts", description: "Accounts per role." })
export class RoleCountsDto {
  @ApiProperty() ADMIN: number;
  @ApiProperty() BUYER: number;
  @ApiProperty() SELLER: number;
  @ApiProperty() SUPPLIER: number;
}

@ApiSchema({ name: "DailyCount" })
export class DailyCountDto {
  @ApiProperty({ example: "2026-12-01", description: "UTC day, YYYY-MM-DD." }) date: string;
  @ApiProperty() count: number;
}

@ApiSchema({ name: "RecentSignIn" })
export class RecentSignInDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Jane Farmer" }) name: string;
  @ApiProperty() email: string;
  @ApiProperty({ enum: ROLES, enumName: "Role" }) role: RoleName;
  @ApiProperty({ format: "date-time" }) lastLoginAt: string;
}

@ApiSchema({ name: "MostAddedPlaceholder" })
export class MostAddedPlaceholderDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Green Farm" }) name: string;
  @ApiProperty() email: string;
  @ApiProperty({ description: "How many users have them in their traders." }) traderCount: number;
  @ApiProperty({ description: "An invite for their email is pending." }) invited: boolean;
}

@ApiSchema({ name: "AdminDashboardPlaceholders", description: "Traders users added who aren't on AgriSync yet." })
export class DashboardPlaceholdersDto {
  @ApiProperty() total: number;
  @ApiProperty({ description: "Placeholders with a pending invite for their email." }) invited: number;
  @ApiProperty({ description: "Added in the last 30 days." }) newLast30Days: number;
  @ApiProperty({ type: [MostAddedPlaceholderDto], description: "The 5 placeholders in the most users' traders." })
  mostAdded: MostAddedPlaceholderDto[];
}

@ApiSchema({ name: "AdminDashboardUsers" })
export class DashboardUsersDto {
  @ApiProperty() total: number;
  @ApiProperty({ type: RoleCountsDto }) byRole: RoleCountsDto;
  @ApiProperty() active: number;
  @ApiProperty() suspended: number;
  @ApiProperty({ description: "Accounts created in the last 30 days." }) newLast30Days: number;
  @ApiProperty() pendingInvites: number;
  @ApiProperty({ type: [DailyCountDto], description: "New accounts per UTC day over the last 30 days, oldest first." })
  signupsByDay: DailyCountDto[];
  @ApiProperty({ type: [RecentSignInDto], description: "The 5 most recent sign-ins." }) recentSignIns: RecentSignInDto[];
  @ApiProperty({ type: DashboardPlaceholdersDto }) placeholders: DashboardPlaceholdersDto;
}

@ApiSchema({ name: "AdminDashboardAi" })
export class DashboardAiDto {
  @ApiProperty({ type: EffectiveAiDto }) effective: EffectiveAiDto;
  @ApiProperty({ description: "Saved AI chats across all users." }) savedChats: number;
  @ApiProperty({ description: "Saved AI chats started in the last 30 days." }) chatsLast30Days: number;
  @ApiProperty({ description: "MCP tokens that work (not revoked or expired), personal and OAuth." }) activeMcpTokens: number;
  @ApiProperty({ description: "Users with at least one working MCP token." }) mcpUsers: number;
  @ApiProperty({ description: "Users who turned AI briefs off for themselves." }) briefsOffUsers: number;
}

@ApiSchema({ name: "OrderStatusCounts", description: "Orders created this month, by status." })
export class OrderStatusCountsDto {
  @ApiProperty() IN_PROGRESS: number;
  @ApiProperty() READY: number;
  @ApiProperty() DELIVERED: number;
  @ApiProperty() CANCELLED: number;
}

@ApiSchema({ name: "AdminDashboardMarketplace" })
export class DashboardMarketplaceDto {
  @ApiProperty({ description: "Open demands on the market feed." }) openDemands: number;
  @ApiProperty({ description: "Open produce offers." }) openOffers: number;
  @ApiProperty({ description: "Orders created since the 1st of this month (UTC)." }) ordersThisMonth: number;
  @ApiProperty({ type: OrderStatusCountsDto }) ordersByStatus: OrderStatusCountsDto;
}

@ApiSchema({ name: "AdminDashboard", description: "Numbers for the admin dashboard. System health comes from /api/health." })
export class AdminDashboardDto {
  @ApiProperty({ type: DashboardUsersDto }) users: DashboardUsersDto;
  @ApiProperty({ type: DashboardAiDto }) ai: DashboardAiDto;
  @ApiProperty({ type: DashboardMarketplaceDto }) marketplace: DashboardMarketplaceDto;
  @ApiProperty({ format: "date-time" }) generatedAt: string;
}
