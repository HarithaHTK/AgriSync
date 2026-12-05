import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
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
import { CategoryDto, CreateCategoryDto, UpdateCategoryDto } from "./dto/product.dto.js";
import { ProductsService } from "./products.service.js";

@ApiTags("products")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("product-categories")
export class CategoriesController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: "List your product categories (with product counts)" })
  @ApiOkResponse({ type: [CategoryDto] })
  list(@CurrentUser() user: User): Promise<CategoryDto[]> {
    return this.products.listCategories(user);
  }

  @Post()
  @ApiOperation({ summary: "Add a product category" })
  @ApiCreatedResponse({ type: CategoryDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiConflictResponse({ description: "You already have a category with this name." })
  create(@CurrentUser() user: User, @Body() dto: CreateCategoryDto): Promise<CategoryDto> {
    return this.products.createCategory(user, dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Rename one of your product categories" })
  @ApiOkResponse({ type: CategoryDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiNotFoundResponse({ description: "No such category of yours." })
  @ApiConflictResponse({ description: "You already have a category with this name." })
  update(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCategoryDto,
  ): Promise<CategoryDto> {
    return this.products.updateCategory(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete one of your categories", description: "Its products are kept, uncategorized." })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such category of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.products.deleteCategory(user, id);
  }
}
