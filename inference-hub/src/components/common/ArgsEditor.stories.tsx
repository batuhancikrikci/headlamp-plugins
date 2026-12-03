import '../../common/icons';
import { Box } from '@mui/material';
import { Meta, StoryFn } from '@storybook/react';
import React from 'react';
import { ArgsEditor } from './ArgsEditor';

export default {
  title: 'Common/ArgsEditor',
} as Meta;

function Editor({ initial }: { initial: string }) {
  const [value, setValue] = React.useState(initial);
  return (
    <Box sx={{ maxWidth: 900, p: 2 }}>
      <ArgsEditor
        label="Extra vLLM arguments"
        target="env"
        placeholder="--max-model-len=32768"
        value={value}
        onChange={setValue}
        helperText='Passed through VLLM_ADDITIONAL_ARGS, which the KServe presets append to "vllm serve".'
      />
    </Box>
  );
}

export const Empty: StoryFn = () => <Editor initial="" />;

export const WithArguments: StoryFn = () => (
  <Editor initial="--max-model-len=32768 --enable-prefix-caching --kv-cache-dtype=fp8 --gpu-memory-utilization=0.92 --enable-auto-tool-choice --tool-call-parser=hermes" />
);

export const WithWarning: StoryFn = () => (
  <Editor initial="--max-model-len=8192 --enforce-eager --max-model-len=4096" />
);
