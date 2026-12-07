import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/widgets/item_loader.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Builds [builder] with the crop that has [id].
class PlanLoader extends ConsumerWidget {
  const PlanLoader({required this.id, required this.builder, super.key});

  final String id;
  final Widget Function(BuildContext context, ProducePlan plan) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return ItemLoader<ProducePlan>(
      title: l10n.navProduce,
      items: ref.watch(producePlansProvider),
      matches: (plan) => plan.id == id,
      builder: builder,
      onRetry: () => ref.invalidate(producePlansProvider),
      goneMessage: l10n.cropGone,
      backLabel: l10n.backToProduce,
      listPath: '/produce',
    );
  }
}
