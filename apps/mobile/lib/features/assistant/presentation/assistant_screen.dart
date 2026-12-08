import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/features/assistant/application/assistant_controller.dart';
import 'package:agrisync/features/assistant/data/assistant_repository.dart';
import 'package:agrisync/features/assistant/presentation/widgets/reply_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Questions about the person's own work, answered from their data.
class AssistantScreen extends ConsumerStatefulWidget {
  const AssistantScreen({super.key});

  @override
  ConsumerState<AssistantScreen> createState() => _AssistantScreenState();
}

class _AssistantScreenState extends ConsumerState<AssistantScreen> {
  final _question = TextEditingController();
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _question.addListener(() => setState(() {}));
    _showEnd();
  }

  @override
  void dispose() {
    _question.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _showEnd() => WidgetsBinding.instance.addPostFrameCallback((_) {
    if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent);
  });

  /// Whether the end of the conversation is in view. Someone who scrolled up
  /// is reading, so the text must not move under them.
  bool get _atEnd =>
      !_scroll.hasClients || _scroll.position.extentAfter < Sizes.touch;

  void _ask(String question) {
    ref.read(assistantControllerProvider.notifier).ask(question);
    _showEnd();
  }

  void _send() {
    if (_question.text.trim().isEmpty ||
        ref.read(assistantControllerProvider).busy) {
      return;
    }
    _ask(_question.text);
    _question.clear();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final conversation = ref.watch(assistantControllerProvider);
    ref.listen(assistantControllerProvider, (_, _) {
      if (_atEnd) _showEnd();
    });

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.assistantTitle),
        actions: [
          if (conversation.messages.isNotEmpty)
            TextButton(
              onPressed: ref.read(assistantControllerProvider.notifier).clear,
              child: Text(l10n.clearChat),
            ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: SingleChildScrollView(
              controller: _scroll,
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: const EdgeInsets.all(Space.screen),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: Space.lg,
                children: conversation.messages.isEmpty
                    ? _start(l10n)
                    : _conversation(l10n, conversation),
              ),
            ),
          ),
          _input(context, busy: conversation.busy),
        ],
      ),
    );
  }

  List<Widget> _start(AppLocalizations l10n) => [
    Text(l10n.assistantIntro, style: AppText.body),
    for (final question in [
      l10n.askWhatFirst,
      l10n.askStockToUse,
      l10n.askMarketNeeds,
    ])
      AppButton.secondary(label: question, onPressed: () => _ask(question)),
  ];

  List<Widget> _conversation(AppLocalizations l10n, Conversation conversation) {
    final answer = conversation.answer;
    return [
      for (final message in conversation.messages)
        if (message.role == AssistantMessageRole.user)
          _Question(message.text)
        else
          ReplyText(message.text),
      if (answer != null) ...[
        if (answer.text.isNotEmpty) ReplyText(answer.text),
        if (answer.text.isEmpty || answer.reading)
          Semantics(
            liveRegion: true,
            child: Text(
              answer.reading ? l10n.assistantReading : l10n.assistantThinking,
              style: AppText.body.copyWith(color: context.colors.textMuted),
            ),
          ),
      ],
      if (conversation.failure case final failure?)
        FormErrors(messages: failure.messages(l10n)),
      if (conversation.failure != null && conversation.canRetry)
        AppButton.secondary(
          label: l10n.tryAgain,
          onPressed: ref.read(assistantControllerProvider.notifier).retry,
        ),
    ];
  }

  Widget _input(BuildContext context, {required bool busy}) {
    final l10n = AppLocalizations.of(context);
    final colors = context.colors;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colors.surface,
        border: Border(top: BorderSide(color: colors.border)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: Space.screen,
            vertical: Space.sm,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: Space.sm,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                spacing: Space.sm,
                children: [
                  Expanded(
                    child: TextField(
                      controller: _question,
                      keyboardType: TextInputType.text,
                      minLines: 1,
                      maxLines: 4,
                      textCapitalization: TextCapitalization.sentences,
                      textInputAction: TextInputAction.send,
                      onEditingComplete: _send,
                      inputFormatters: [
                        LengthLimitingTextInputFormatter(
                          AssistantRepository.maxCharacters,
                        ),
                      ],
                      decoration: InputDecoration(
                        hintText: l10n.askQuestionHint,
                      ),
                    ),
                  ),
                  IconButton.filled(
                    tooltip: l10n.sendQuestion,
                    onPressed: busy || _question.text.trim().isEmpty
                        ? null
                        : _send,
                    icon: const Icon(Icons.arrow_upward),
                  ),
                ],
              ),
              Text(
                l10n.assistantCanBeWrong,
                style: AppText.small.copyWith(color: colors.textMuted),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// What the person asked, set apart from the answers.
class _Question extends StatelessWidget {
  const _Question(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors.neutral;
    return Align(
      alignment: AlignmentDirectional.centerEnd,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: colors.background,
          borderRadius: Corners.card,
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: Space.md,
            vertical: Space.sm,
          ),
          child: Text(text, style: AppText.body),
        ),
      ),
    );
  }
}
