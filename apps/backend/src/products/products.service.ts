import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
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
