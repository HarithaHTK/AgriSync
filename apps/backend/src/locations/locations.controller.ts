import { Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { CreateLocationDto, LocationDto, MarketLocationDto, RegionsDto, TraderLocationDto, UpdateLocationDto } from "./dto/location.dto.js";
import { LocationsService } from "./locations.service.js";
import { SRI_LANKA_REGIONS } from "./regions.js";

@ApiTags("locations")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("locations")
export class LocationsController {
  constructor(private readonly locations: LocationsService) {}

  @Get()
  @ApiOperation({ summary: "Your saved locations", description: "Default first, then by name." })
  @ApiOkResponse({ type: [LocationDto] })
  list(@CurrentUser() user: User): Promise<LocationDto[]> {
    return this.locations.list(user);
  }

  // Declared before :id routes so "regions" isn't read as an id.
  @Get("regions")
  @Header("Cache-Control", "private, max-age=86400")
  @ApiOperation({
    summary: "Sri Lanka provinces, districts and cities",
    description: "For the address dropdowns. A location's city must be in its district, and its district in its province.",
  })
  @ApiOkResponse({ type: RegionsDto })
  regions(): RegionsDto {
    return SRI_LANKA_REGIONS;
  }

  @Get("traders")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Your traders' locations",
    description:
      "Saved locations of your traders who are AgriSync users, for the map. Each comes with your name for the trader and " +
      "whether they buy or sell (suppliers sell); no addresses, and coordinates are rounded to about 1 km.",
  })
  @ApiOkResponse({ type: [TraderLocationDto] })
  @ApiForbiddenResponse({ description: "Signed in as an admin." })
  traderLocations(@CurrentUser() user: User): Promise<TraderLocationDto[]> {
    return this.locations.listTraderLocations(user);
  }

  @Get("market")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Locations across the market",
    description:
      "Every other buyer's, seller's and supplier's saved locations, for the map: only whether they buy or sell (suppliers " +
      "sell), the city / district / province, and coordinates rounded to about 1 km. Nothing that identifies anyone.",
  })
  @ApiOkResponse({ type: [MarketLocationDto] })
  @ApiForbiddenResponse({ description: "Signed in as an admin." })
  marketLocations(@CurrentUser() user: User): Promise<MarketLocationDto[]> {
    return this.locations.listMarketLocations(user);
  }

  @Post()
  @ApiOperation({
    summary: "Save a location",
    description: "Your first location becomes your default. Saving with `isDefault: true` moves the default here.",
  })
  @ApiCreatedResponse({ type: LocationDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  create(@CurrentUser() user: User, @Body() dto: CreateLocationDto): Promise<LocationDto> {
    return this.locations.create(user, dto);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Edit a location",
    description: "`isDefault: true` makes it your default. The default moves only by choosing another one, so `false` on it is ignored.",
  })
  @ApiOkResponse({ type: LocationDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiNotFoundResponse({ description: "No such location of yours." })
  update(
    @CurrentUser() user: User,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateLocationDto,
  ): Promise<LocationDto> {
    return this.locations.update(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete a location", description: "Deleting your default makes your oldest remaining location the default." })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such location of yours." })
  async remove(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    await this.locations.remove(user, id);
  }
}
