import { Box, Text } from '../../ink.js'

/**
 * 光环新网品牌字标：替代上游 Clawd ASCII 吉祥物作为启动 Logo。
 *
 * 原机器人占位宽 9 列（三行 ▐▛███▜▌ 拼图），外层固定 width={9} 保持右侧
 * 信息列（版本 / 模型 / cwd）的横向位置不变；内容为细边框（round，1 列宽
 * 圆角单线）包住的两行汉字「光环 / 新网」。
 */
export function GuanghuanLogo() {
  return (
    <Box width={9}>
      <Box borderStyle="round" borderColor="clawd_body" flexDirection="column">
        <Text bold color="clawd_body">
          光环
        </Text>
        <Text bold color="clawd_body">
          新网
        </Text>
      </Box>
    </Box>
  )
}
