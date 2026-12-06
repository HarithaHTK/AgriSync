import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// The logo with the tagline and description, as on the web portal's sign-in
/// page. Shown at the top of the sign-in and register screens.
class BrandHeader extends StatelessWidget {
  const BrandHeader({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final colors = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;

    // The logo's lettering is dark green on a clear background, so in the dark
    // theme it sits on a light panel to stay readable.
    Widget logo = Image.asset(
      'assets/brand/logo-full.png',
      semanticLabel: l10n.appName,
      fit: BoxFit.contain,
    );
    if (dark) {
      logo = DecoratedBox(
        decoration: BoxDecoration(
          color: AppColors.light.surface,
          borderRadius: Corners.card,
        ),
        child: Padding(padding: const EdgeInsets.all(Space.lg), child: logo),
      );
    }

    final audience = l10n.brandAudience;
    final description = l10n.brandDescription(audience: audience);
    final at = description.indexOf(audience);
    final body = AppText.body.copyWith(color: colors.text);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: Space.md,
      children: [
        Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 280),
            child: logo,
          ),
        ),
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
