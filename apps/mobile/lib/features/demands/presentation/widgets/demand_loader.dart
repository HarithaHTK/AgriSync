import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/features/demands/application/demands_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Builds [builder] with your demand that has [id].
class DemandLoader extends ConsumerWidget {
  const DemandLoader({required this.id, required this.builder, super.key});

  final String id;
  final Widget Function(BuildContext context, Demand demand) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<Demand>(
      title: l10n.detailDemand,
      items: ref.watch(demandsProvider),
      matches: (demand) => demand.id == id,
      builder: builder,
      onRetry: () => ref.invalidate(demandsProvider),
      goneMessage: l10n.demandGone,
      backLabel: l10n.backToDemands,
      listPath: '/demands',
    );
  }
}
