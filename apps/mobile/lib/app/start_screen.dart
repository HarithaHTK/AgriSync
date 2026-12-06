import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/foundation.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Placeholder until sign-in exists (roadmap task 1.1).
class StartScreen extends StatelessWidget {
  const StartScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(AppLocalizations.of(context).appName)),
      body: kDebugMode
          ? Padding(
              padding: const EdgeInsets.all(Space.screen),
              child: AppButton.secondary(
                label: 'Widget gallery',
                onPressed: () => context.go('/gallery'),
              ),
            )
          : null,
    );
  }
}
