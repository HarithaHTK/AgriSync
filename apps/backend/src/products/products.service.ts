import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { type ImportPreviewDto, type ImportResultDto, readImportCsv, toPreview } from "../common/import.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { checkProductRows, PRODUCT_COLUMNS, PRODUCT_REQUIRED } from "./products-import.js";
import type {
  CategoryDto,
  CreateCategoryDto,
  CreateProductDto,
  ProductDto,
  UpdateCategoryDto,
  UpdateProductDto,
} from "./dto/product.dto.js";

const PRODUCT_SELECT = {
  id: true,
  name: true,
  unit: true,
  description: true,
  createdAt: true,
  category: { select: { id: true, name: true } },
} as const;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof PRODUCT_SELECT }>;
const toProductDto = (p: ProductRow): ProductDto => ({ ...p, createdAt: p.createdAt.toISOString() });

/** Turns a unique-name violation into a readable 409. */
async function uniqueName<T>(what: "product" | "category", run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new ConflictException(`You already have a ${what} with this name.`);
    }
    throw e;
  }
}

/** Each buyer/seller's own products and categories. Every query is scoped to the caller. */
@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- Categories ----

  async listCategories(user: User): Promise<CategoryDto[]> {
    const rows = await this.prisma.productCategory.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      include: { _count: { select: { products: true } } },
    });
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      productCount: c._count.products,
      createdAt: c.createdAt.toISOString(),
    }));
  }

  async createCategory(user: User, dto: CreateCategoryDto): Promise<CategoryDto> {
    const c = await uniqueName("category", () =>
      this.prisma.productCategory.create({ data: { userId: user.id, name: dto.name } }),
    );
    return { id: c.id, name: c.name, productCount: 0, createdAt: c.createdAt.toISOString() };
  }

  async updateCategory(user: User, id: string, dto: UpdateCategoryDto): Promise<CategoryDto> {
    await this.categoryOrThrow(user, id);
    const c = await uniqueName("category", () =>
      this.prisma.productCategory.update({
        where: { id },
        data: { name: dto.name },
        include: { _count: { select: { products: true } } },
      }),
    );
    return { id: c.id, name: c.name, productCount: c._count.products, createdAt: c.createdAt.toISOString() };
  }

  /** Its products stay, uncategorized (ON DELETE SET NULL). */
  async deleteCategory(user: User, id: string): Promise<void> {
    const { count } = await this.prisma.productCategory.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw new NotFoundException("Category not found.");
  }

  // ---- Products ----

  async listProducts(user: User): Promise<ProductDto[]> {
    const rows = await this.prisma.product.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: PRODUCT_SELECT,
    });
    return rows.map(toProductDto);
  }

  async createProduct(user: User, dto: CreateProductDto): Promise<ProductDto> {
    await this.assertOwnCategory(user, dto.categoryId);
    const p = await uniqueName("product", () =>
      this.prisma.product.create({
        data: {
          userId: user.id,
          name: dto.name,
          unit: dto.unit,
          description: dto.description ?? null,
          categoryId: dto.categoryId ?? null,
        },
        select: PRODUCT_SELECT,
      }),
    );
    return toProductDto(p);
  }

  async updateProduct(user: User, id: string, dto: UpdateProductDto): Promise<ProductDto> {
    await this.productOrThrow(user, id);
    await this.assertOwnCategory(user, dto.categoryId);
    const [p] = await uniqueName("product", () =>
      this.prisma.$transaction([
        this.prisma.product.update({ where: { id }, data: dto, select: PRODUCT_SELECT }),
        // Keep the stored name on past consumption in step, so it's current even after the product is deleted.
        ...(dto.name
          ? [this.prisma.consumptionRecord.updateMany({ where: { productId: id }, data: { productName: dto.name } })]
          : []),
      ]),
    );
    return toProductDto(p);
  }

  /** Past consumption records keep the product's name (ON DELETE SET NULL on product_id). */
  async deleteProduct(user: User, id: string): Promise<void> {
    const { count } = await this.prisma.product.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw new NotFoundException("Product not found.");
  }

  // ---- CSV import ----

  private async checkImport(user: User, csv: string) {
    const { rows, warnings } = readImportCsv(csv, PRODUCT_COLUMNS, PRODUCT_REQUIRED);
    const [products, categories] = await Promise.all([
      this.prisma.product.findMany({ where: { userId: user.id }, select: { name: true } }),
      this.prisma.productCategory.findMany({ where: { userId: user.id }, select: { id: true, name: true } }),
    ]);
    const checked = checkProductRows(
      rows,
      products.map((p) => p.name),
      categories.map((c) => c.name),
    );
    return { checked, warnings, categories };
  }

  /** Validates a products CSV without saving anything. */
  async previewImport(user: User, csv: string): Promise<ImportPreviewDto> {
    const { checked, warnings } = await this.checkImport(user, csv);
    return toPreview(PRODUCT_COLUMNS, checked, warnings);
  }

  /** Re-validates the CSV and saves the accepted rows (creating missing categories) in one transaction. */
  async importCsv(user: User, csv: string): Promise<ImportResultDto> {
    const { checked, categories } = await this.checkImport(user, csv);
    const accepted = checked.flatMap((c) => (c.ok ? [c.value] : []));
    if (!accepted.length) throw new BadRequestException("No valid rows to import. Fix the rejected rows and upload again.");

    const created = await uniqueName("product", () =>
      this.prisma.$transaction(async (tx) => {
        const idByName = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
        const createdCategories: string[] = [];
        for (const v of accepted) {
          if (!v.category || idByName.has(v.category.toLowerCase())) continue;
          const c = await tx.productCategory.create({ data: { userId: user.id, name: v.category } });
          idByName.set(v.category.toLowerCase(), c.id);
          createdCategories.push(c.name);
        }
        await tx.product.createMany({
          data: accepted.map((v) => ({
            userId: user.id,
            name: v.name,
            unit: v.unit,
            description: v.description,
            categoryId: v.category ? idByName.get(v.category.toLowerCase())! : null,
          })),
        });
        return createdCategories;
      }),
    );
    return { imported: accepted.length, skipped: checked.length - accepted.length, createdCategories: created };
  }

  private async categoryOrThrow(user: User, id: string) {
    const c = await this.prisma.productCategory.findFirst({ where: { id, userId: user.id } });
    if (!c) throw new NotFoundException("Category not found.");
    return c;
  }

  private async productOrThrow(user: User, id: string) {
    const p = await this.prisma.product.findFirst({ where: { id, userId: user.id } });
    if (!p) throw new NotFoundException("Product not found.");
    return p;
  }

  private async assertOwnCategory(user: User, categoryId: string | null | undefined) {
    if (!categoryId) return;
    const owned = await this.prisma.productCategory.count({ where: { id: categoryId, userId: user.id } });
    if (!owned) throw new BadRequestException("Choose one of your categories.");
  }
}
