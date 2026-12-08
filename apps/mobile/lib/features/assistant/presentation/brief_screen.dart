import 'dart:async';

import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/core/widgets/working_text.dart';
import 'package:agrisync/features/assistant/application/assistant_controller.dart';
import 'package:agrisync/features/assistant/application/brief_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Today's brief in full.
class BriefScreen extends ConsumerWidget {
  const BriefScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final BriefState(:brief, :writing, :failure) = ref.watch(
      briefControllerProvider,
    );
    final controller = ref.read(briefControllerProvider.notifier);
    final reasons = failure?.messages(l10n) ?? const [];

    if (brief == null) {
      return Scaffold(
        appBar: AppBar(title: Text(l10n.briefTitle)),
        body: writing
            ? ListView(
                children: [
                  Padding(
                    padding: const EdgeInsets.all(Space.screen),
                    child: WorkingText(l10n.briefWriting),
                  ),
                  const LoadingRows(),
                ],
              )
            : failure == null
            ? EmptyState(message: l10n.briefNone)
            : ErrorState(
                message: reasons.join('\n'),
                onRetry: controller.refreshIfOld,
              ),
      );
    }

    final parts = [
      (l10n.briefMarket, brief.market),
      (l10n.briefProduce, brief.produce),
      (l10n.briefBusiness, brief.business),
      (l10n.briefStocks, brief.stocks),
      (l10n.briefWeather, brief.weather),
    ];
    return ActionScaffold(
      title: l10n.briefTitle,
      actions: [
        AppButton.primary(
          label: l10n.askAboutBrief,
          onPressed: writing
              ? null
              : () {
                  ref
                      .read(assistantControllerProvider.notifier)
                      .ask(l10n.askAboutBriefQuestion);
                  unawaited(context.push('/assistant'));
                },
        ),
        AppButton.secondary(
          label: l10n.writeAgain,
          busy: writing,
          onPressed: controller.writeAgain,
        ),
      ],
      children: [
        if (reasons.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: Space.lg),
            child: FormErrors(messages: reasons),
          ),
        Text(brief.headline, style: AppText.title),
        for (final (title, text) in parts)
          if (text != null && text.isNotEmpty)
            Section(
              title: title,
              children: [Text(text, style: AppText.body)],
            ),
        Padding(
          padding: const EdgeInsets.only(top: Space.xl),
          child: Text(
            '${l10n.briefWrittenAt(time: context.format.timestamp(brief.generatedAt))}\n'
            '${l10n.assistantCanBeWrong}',
            style: AppText.small.copyWith(color: context.colors.textMuted),
          ),
        ),
      ],
    );
  }
}
