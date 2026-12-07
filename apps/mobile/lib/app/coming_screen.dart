import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Stands in for a screen that a later roadmap task builds.
class ComingScreen extends StatelessWidget {
  const ComingScreen(this.destination, {super.key});

  final Destination destination;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final name = destination.label(l10n);
    return Scaffold(
      appBar: AppBar(title: Text(name)),
      body: EmptyState(message: l10n.notInAppYet(name: name)),
    );
  }
}
