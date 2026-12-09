import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/features/home/application/home_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// The bottom navigation around the role's tabs. Each tab keeps its own stack.
class RoleShell extends ConsumerWidget {
  const RoleShell({required this.tabs, required this.shell, super.key});

  final List<Destination> tabs;
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      body: shell,
      bottomNavigationBar: DecoratedBox(
        position: DecorationPosition.foreground,
        decoration: BoxDecoration(
          border: Border(top: BorderSide(color: context.colors.border)),
        ),
        child: NavigationBar(
          selectedIndex: shell.currentIndex,
          onDestinationSelected: (index) {
            // Others act on what Home lists, so ask again on coming to it.
            if (tabs[index] == Destination.home) {
              refreshHome(ProviderScope.containerOf(context, listen: false));
            }
            // Tapping the current tab goes back to its first screen.
            shell.goBranch(index, initialLocation: index == shell.currentIndex);
          },
          destinations: [
            for (final tab in tabs)
              NavigationDestination(
                icon: Icon(tab.icon),
                selectedIcon: Icon(tab.selectedIcon ?? tab.icon),
                label: tab.label(l10n),
              ),
          ],
        ),
      ),
    );
  }
}
