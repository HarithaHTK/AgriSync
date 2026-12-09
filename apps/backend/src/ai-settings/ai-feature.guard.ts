import { applyDecorators, type CanActivate, type ExecutionContext, Injectable, SetMetadata, UseGuards } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type AiFeature, AiSettingsService } from "./ai-settings.service.js";

const AI_FEATURE_KEY = "aiFeature";

/** Answers 503 when an admin turned this AI feature off (or Gemini isn't set up). Put it after AuthGuard so 401 comes first. */
@Injectable()
export class AiFeatureGuard implements CanActivate {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const feature = this.reflector.getAllAndOverride<AiFeature | undefined>(AI_FEATURE_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (feature) await this.settings.assertOn(feature);
    return true;
  }
}

/** Requires the given AI feature to be on (Manage AI page). On a controller, covers every route in it. */
export const RequireAi = (feature: AiFeature) => applyDecorators(SetMetadata(AI_FEATURE_KEY, feature), UseGuards(AiFeatureGuard));
