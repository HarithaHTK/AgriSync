import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// The AgriSync logo, no wider than [maxWidth].
class BrandLogo extends StatelessWidget {
  const BrandLogo({required this.maxWidth, super.key});

  final double maxWidth;

  @override
  Widget build(BuildContext context) {
    Widget logo = Image.asset(
      'assets/brand/logo-full.png',
      semanticLabel: AppLocalizations.of(context).appName,
      fit: BoxFit.contain,
    );
    // The logo's lettering is dark green on a clear background, so in the dark
    // theme it sits on a light panel to stay readable.
    if (Theme.of(context).brightness == Brightness.dark) {
      logo = DecoratedBox(
        decoration: BoxDecoration(
          color: AppColors.light.surface,
          borderRadius: Corners.card,
        ),
        child: Padding(padding: const EdgeInsets.all(Space.md), child: logo),
      );
    }
    return Center(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxWidth),
        child: logo,
      ),
    );
  }
}

/// The logo with the tagline and description, as beside the web portal's
/// sign-in card. Shown on the splash screen.
class BrandHeader extends StatelessWidget {
  const BrandHeader({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final colors = context.colors;

    final audience = l10n.brandAudience;
    final description = l10n.brandDescription(audience: audience);
    final at = description.indexOf(audience);
    final body = AppText.body.copyWith(color: colors.text);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: Space.md,
      children: [
        const BrandLogo(maxWidth: 280),
        const SizedBox(height: Space.sm),
        Text(
          l10n.brandTagline,
          textAlign: TextAlign.center,
          style: AppText.title.copyWith(color: colors.primary),
        ),
        Text.rich(
          textAlign: TextAlign.center,
          TextSpan(
            style: body,
            children: at < 0
                ? [TextSpan(text: description)]
                : [
                    TextSpan(text: description.substring(0, at)),
                    TextSpan(
                      text: audience,
                      style: body.copyWith(fontWeight: FontWeight.w600),
                    ),
                    TextSpan(text: description.substring(at + audience.length)),
                  ],
          ),
        ),
      ],
    );
  }
}
