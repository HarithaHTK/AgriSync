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
import { ImportCsvDto, ImportPreviewDto, ImportResultDto } from "../common/import.js";
import { CreateProductDto, ProductDto, UpdateProductDto } from "./dto/product.dto.js";
import { ProductsService } from "./products.service.js";

@ApiTags("products")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("products")
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: "List your products" })
  @ApiOkResponse({ type: [ProductDto] })
  list(@CurrentUser() user: User): Promise<ProductDto[]> {
    return this.products.listProducts(user);
  }

  @Post()
  @ApiOperation({ summary: "Add a product" })
  @ApiCreatedResponse({ type: ProductDto })
  @ApiBadRequestResponse({ description: "Validation failed, or the category isn't yours." })
  @ApiConflictResponse({ description: "You already have a product with this name." })
  create(@CurrentUser() user: User, @Body() dto: CreateProductDto): Promise<ProductDto> {
    return this.products.createProduct(user, dto);
  }

  @Post("import/preview")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Check a products CSV (nothing is saved)",
    description:
      "Columns: name*, category, unit*, description. Each row comes back ACCEPTED (with notes, e.g. a new " +
      "category will be created) or REJECTED (with reasons, e.g. you already have a product with that name).",
  })
  @ApiOkResponse({ type: ImportPreviewDto })
  @ApiBadRequestResponse({ description: "Empty file, missing columns, or more than 1,000 rows." })
  previewImport(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportPreviewDto> {
    return this.products.previewImport(user, dto.csv);
  }

  @Post("import")
  @ApiOperation({
    summary: "Import the accepted rows of a products CSV",
    description: "Re-checks the same CSV and saves only accepted rows, creating missing categories. Rejected rows are skipped.",
  })
  @ApiCreatedResponse({ type: ImportResultDto })
  @ApiBadRequestResponse({ description: "Empty file, missing columns, too many rows, or no valid rows." })
  importCsv(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportResultDto> {
    return this.products.importCsv(user, dto.csv);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit one of your products" })
  @ApiOkResponse({ type: ProductDto })
  @ApiBadRequestResponse({ description: "Validation failed, or the category isn't yours." })
  @ApiNotFoundResponse({ description: "No such product of yours." })
  @ApiConflictResponse({ description: "You already have a product with this name." })
  update(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProductDto,
  ): Promise<ProductDto> {
    return this.products.updateProduct(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Delete one of your products",
    description: "Past consumption records are kept and still show the product's name.",
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such product of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.products.deleteProduct(user, id);
  }
}
